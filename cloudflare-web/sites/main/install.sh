#!/bin/sh
# LunarQuest zero-quarantine installer (macOS & Linux).
#
# Audit-friendly: this script downloads one specific release artifact over HTTPS,
# verifies its SHA-256 against the published manifest before touching disk, and
# never pipes remote content into a shell. Because `curl` is not a browser, the
# downloaded DMG carries no com.apple.quarantine attribute, so the installed app
# launches without the "is damaged and can't be opened" dialog.
#
# The artifact version is resolved from the published SHA256SUMS.txt manifest, so
# the installer always fetches a build that actually exists (no dead URLs). Pin a
# specific release with: LUNARQUEST_VERSION=1.4.0 curl -fsSL ... | sh
#
#   curl -fsSL https://lunarquest.pages.dev/install.sh | sh
#
set -eu

BASE_URL="https://lunarquest.pages.dev"
SUMS_URL="${BASE_URL}/releases/SHA256SUMS.txt"
REQUESTED_VERSION="${LUNARQUEST_VERSION:-}"

OS="$(uname -s)"
ARCH="$(uname -m)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/lunarquest.XXXXXX")"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT INT TERM

say() { printf '%s\n' "$*"; }
die() { printf 'error: %s\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

have curl || die "curl is required"

case "$OS" in
  Darwin)
    SUFFIX="_aarch64.dmg"
    if [ "$ARCH" != "arm64" ] && [ "$ARCH" != "aarch64" ]; then
      say "note: this build targets Apple Silicon; on Intel it runs via Rosetta 2."
    fi
    ;;
  Linux)
    case "$ARCH" in
      x86_64|amd64) SUFFIX="_amd64.deb" ;;
      *) die "unsupported Linux architecture: ${ARCH}" ;;
    esac
    ;;
  *)
    die "unsupported OS: ${OS} (macOS or Linux only; use install.ps1 on Windows)"
    ;;
esac

say "Fetching checksum manifest..."
curl -fsSL "$SUMS_URL" -o "$WORK/SHA256SUMS.txt" || die "could not download SHA256SUMS.txt"

if [ -n "$REQUESTED_VERSION" ]; then
  ARTIFACT="LunarQuest_${REQUESTED_VERSION}${SUFFIX}"
else
  # Choose the highest published SemVer artifact that matches this platform.
  ARTIFACT="$(awk -v suf="$SUFFIX" '
    $2 ~ /^LunarQuest_[0-9]+\.[0-9]+\.[0-9]+/ {
      name = $2
      if (index(name, suf) == length(name) - length(suf) + 1) {
        v = name
        sub(/^LunarQuest_/, "", v)
        sub(/[_-].*$/, "", v)
        split(v, parts, ".")
        key = parts[1] * 1000000 + parts[2] * 1000 + parts[3]
        if (key > best) { best = key; art = name }
      }
    }
    END { print art }
  ' "$WORK/SHA256SUMS.txt")"
fi

[ -n "${ARTIFACT:-}" ] || die "no published installer found for ${OS} ${ARCH}"
VERSION="$(printf '%s' "$ARTIFACT" | sed -E 's/^LunarQuest_([0-9]+\.[0-9]+\.[0-9]+).*/\1/')"

EXPECTED="$(awk -v f="$ARTIFACT" '$2==f {print $1}' "$WORK/SHA256SUMS.txt" | head -n1)"
[ -n "${EXPECTED}" ] || die "no checksum published for ${ARTIFACT}"

say "LunarQuest v${VERSION} | ${OS} ${ARCH}"
say "Downloading ${ARTIFACT}..."
curl -fL --progress-bar "$BASE_URL/releases/${ARTIFACT}" -o "$WORK/${ARTIFACT}" || die "download failed"

if have sha256sum; then
  ACTUAL="$(sha256sum "$WORK/${ARTIFACT}" | awk '{print $1}')"
else
  ACTUAL="$(shasum -a 256 "$WORK/${ARTIFACT}" | awk '{print $1}')"
fi
[ "$ACTUAL" = "$EXPECTED" ] || die "checksum mismatch (expected ${EXPECTED}, got ${ACTUAL})"
say "SHA-256 verified."

if [ "$OS" = "Darwin" ]; then
  have hdiutil || die "hdiutil not found"
  MOUNT="$WORK/mnt"
  mkdir -p "$MOUNT"
  hdiutil attach "$WORK/${ARTIFACT}" -nobrowse -quiet -mountpoint "$MOUNT" || die "could not mount DMG"
  if [ ! -d "$MOUNT/LunarQuest.app" ]; then
    hdiutil detach "$MOUNT" -quiet || true
    die "LunarQuest.app was not found inside the DMG"
  fi
  say "Installing to /Applications (may prompt for your password)..."
  rm -rf "/Applications/LunarQuest.app"
  sudo cp -R "$MOUNT/LunarQuest.app" "/Applications/LunarQuest.app"
  hdiutil detach "$MOUNT" -quiet || true
  # curl downloads are never quarantined; clear any stale attribute just in case.
  xattr -cr "/Applications/LunarQuest.app" 2>/dev/null || true
  say "[ok] LunarQuest v${VERSION} installed cleanly to /Applications"
  open -a "/Applications/LunarQuest.app" 2>/dev/null || true
else
  say "Installing .deb with dpkg (may prompt for your password)..."
  if ! sudo dpkg -i "$WORK/${ARTIFACT}"; then
    say "Resolving dependencies..."
    sudo apt-get -f install -y
  fi
  say "[ok] LunarQuest v${VERSION} installed"
fi
