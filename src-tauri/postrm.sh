#!/bin/sh
set -e

# LunarQuest Debian package post-removal script.
#
# Package maintainer scripts run as root. Deleting files from every home directory on the machine
# is both unnecessary and dangerous (a user directory named "GameLaunchers" could be unrelated
# data), so purge only touches root's own files plus the invoking sudo user's files.

if [ "$1" = "purge" ]; then
    remove_for_home() {
        user_home="$1"
        [ -n "$user_home" ] || return 0
        [ -d "$user_home" ] || return 0
        rm -rf "$user_home/.config/lunarquest" 2>/dev/null || true
        rm -rf "$user_home/.local/share/lunarquest" 2>/dev/null || true
        rm -rf "$user_home/.cache/lunarquest" 2>/dev/null || true
        rm -rf "$user_home/GameLaunchers" 2>/dev/null || true
        rm -f "$user_home/.config/autostart/lunarquest.desktop" 2>/dev/null || true
    }

    remove_for_home "/root"
    if [ -n "${SUDO_USER:-}" ] && [ "$SUDO_USER" != "root" ]; then
        # Resolve the invoking user's home via the passwd database, never by string concatenation.
        sudo_home="$(getent passwd "$SUDO_USER" 2>/dev/null | cut -d: -f6)"
        if [ -n "$sudo_home" ] && [ "$sudo_home" != "/root" ]; then
            remove_for_home "$sudo_home"
        fi
    fi
fi

exit 0
