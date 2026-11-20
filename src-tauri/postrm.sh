#!/bin/sh
set -e

# LunarQuest Debian package post-removal script
# Purges any leftover user configurations, cache, autostart, and sandbox directories on purge.

if [ "$1" = "purge" ]; then
    # Look for user directories to clean
    for user_home in /home/* /root; do
        if [ -d "$user_home" ]; then
            rm -rf "$user_home/.config/lunarquest" 2>/dev/null || true
            rm -rf "$user_home/.local/share/lunarquest" 2>/dev/null || true
            rm -rf "$user_home/.cache/lunarquest" 2>/dev/null || true
            rm -rf "$user_home/GameLaunchers" 2>/dev/null || true
            rm -f "$user_home/.config/autostart/lunarquest.desktop" 2>/dev/null || true
        fi
    done
fi

exit 0
