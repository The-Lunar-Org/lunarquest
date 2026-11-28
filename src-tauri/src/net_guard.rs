//! Outbound URL validation for user-influenced fetches.
//!
//! The desktop app fetches a user-configured registry, runner artwork, and public feeds. Only
//! public HTTPS endpoints are allowed; loopback, private, link-local, CGNAT, multicast, and
//! unspecified addresses are rejected before a socket is opened. Redirects are disabled by the
//! clients so a public URL cannot bounce into an internal service.

use std::net::IpAddr;

fn blocked_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            let [a, b, c, _] = v4.octets();
            v4.is_loopback()
                || v4.is_private()
                || v4.is_link_local()
                || v4.is_unspecified()
                || v4.is_broadcast()
                || v4.is_documentation()
                || v4.is_multicast()
                || a == 0
                || a >= 240
                || (a == 100 && (64..=127).contains(&b))
                || (a == 198 && (b == 18 || b == 19))
                || (a == 192 && b == 0 && c == 0)
                || (a == 192 && b == 0 && c == 2)
                || (a == 198 && b == 51 && c == 100)
                || (a == 203 && b == 0 && c == 113)
        }
        IpAddr::V6(v6) => {
            v6.is_loopback()
                || v6.is_unspecified()
                || v6.is_multicast()
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                || (v6.segments()[0] & 0xffc0) == 0xfe80
        }
    }
}

fn validate_parts(url: &reqwest::Url) -> Result<String, String> {
    if url.scheme() != "https" {
        return Err("Only HTTPS URLs are allowed.".to_string());
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err("URL must not contain embedded credentials.".to_string());
    }
    let host = url
        .host_str()
        .ok_or_else(|| "URL has no host.".to_string())?
        .trim()
        .trim_start_matches('[')
        .trim_end_matches(']')
        .to_ascii_lowercase();
    if host == "localhost" || host.ends_with(".localhost") || host.ends_with(".local") || host.ends_with(".internal") {
        return Err("Refusing a local or internal host.".to_string());
    }
    if let Ok(ip) = host.parse::<IpAddr>() {
        if blocked_ip(ip) {
            return Err("Refusing a private or loopback address.".to_string());
        }
    }
    Ok(host)
}

/// Syntax-only validation for synchronous settings normalization. DNS is not resolved here; the
/// fetch path performs the full validation before any request is sent.
pub fn validate_https_url_syntax(raw: &str) -> Result<reqwest::Url, String> {
    let url = reqwest::Url::parse(raw.trim()).map_err(|error| format!("Invalid URL: {}", error))?;
    validate_parts(&url)?;
    Ok(url)
}

/// Full validation: syntax, host policy, and DNS resolution. Any resolved private/loopback
/// address rejects the URL. A public URL that later changes DNS can still rebind between this
/// check and the request; the clients also disable redirects and cap the response size.
pub async fn validate_https_url(raw: &str) -> Result<reqwest::Url, String> {
    let url = validate_https_url_syntax(raw)?;
    let host = url
        .host_str()
        .ok_or_else(|| "URL has no host.".to_string())?
        .trim_start_matches('[')
        .trim_end_matches(']')
        .to_string();
    let port = url.port_or_known_default().unwrap_or(443);
    let mut resolved = 0usize;
    let addresses = tokio::net::lookup_host((host.as_str(), port))
        .await
        .map_err(|error| format!("Could not resolve {}: {}", host, error))?;
    for address in addresses {
        resolved += 1;
        if blocked_ip(address.ip()) {
            return Err("Refusing a host that resolves to a private or loopback address.".to_string());
        }
    }
    if resolved == 0 {
        return Err("Host did not resolve to an address.".to_string());
    }
    Ok(url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_private_and_loopback_literals() {
        for value in [
            "https://127.0.0.1/",
            "https://10.0.0.1/",
            "https://169.254.169.254/",
            "https://192.168.1.1/",
            "https://[::1]/",
            "https://[fc00::1]/",
            "https://localhost/",
            "https://service.internal/",
            "http://example.com/",
        ] {
            assert!(validate_https_url_syntax(value).is_err(), "{value} must be rejected");
        }
        assert!(validate_https_url_syntax("https://example.com/catalog.json").is_ok());
    }

    #[test]
    fn rejects_embedded_credentials() {
        assert!(validate_https_url_syntax("https://user:pass@example.com/").is_err());
    }
}
