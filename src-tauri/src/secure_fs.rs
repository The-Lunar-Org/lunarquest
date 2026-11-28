//! Hardened local filesystem writes.
//!
//! Every file that can contain a credential, key, or user export is written with `O_NOFOLLOW`
//! and `0600` on Unix, and the app-data directory is restricted to `0700`. This closes the
//! check-then-write symlink race that `std::fs::write` alone leaves open.

use std::io::Write;
use std::path::Path;

/// Write `bytes` to `path`, refusing to follow a symlink and setting private permissions.
pub fn write_private(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut options = std::fs::OpenOptions::new();
    options.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NOFOLLOW).mode(0o600);
    }
    let mut file = options.open(path)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    set_private_permissions(path);
    Ok(())
}

/// Restrict a file to the current user on Unix. No-op on Windows, where the user profile ACL
/// already excludes other standard users.
pub fn set_private_permissions(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
    }
    #[cfg(not(unix))]
    {
        let _ = path;
    }
}

/// Restrict a directory to the current user on Unix.
pub fn set_private_dir_permissions(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o700));
    }
    #[cfg(not(unix))]
    {
        let _ = path;
    }
}
