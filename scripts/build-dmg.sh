#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR"

echo "🔐 [1/5] Stripping xattrs and deep ad-hoc signing LunarQuest.app..."
APP_PATH="src-tauri/target/release/bundle/macos/LunarQuest.app"

if [ ! -d "$APP_PATH" ]; then
    echo "Error: $APP_PATH not found. Run npm run tauri build first."
    exit 1
fi

xattr -cr "$APP_PATH"
codesign --force --deep --sign - "$APP_PATH"
codesign --verify --deep --strict --verbose=2 "$APP_PATH"

echo "📦 [2/5] Staging DMG contents..."
STAGING_DIR="/tmp/lunarquest_dmg_staging"
rm -rf "$STAGING_DIR"
mkdir -p "$STAGING_DIR"

cp -R "$APP_PATH" "$STAGING_DIR/LunarQuest.app"
ln -s /Applications "$STAGING_DIR/Applications"

# Copy volume icon if available
if [ -f "src-tauri/icons/icon.icns" ]; then
    cp "src-tauri/icons/icon.icns" "$STAGING_DIR/.VolumeIcon.icns"
fi

echo "💿 [3/5] Creating DMG with hdiutil..."
mkdir -p dist-release
VERSION="$(node -p "require('./package.json').version")"
DMG_PATH="dist-release/LunarQuest_${VERSION}_aarch64.dmg"
rm -f "$DMG_PATH"

hdiutil create -volname "LunarQuest" -srcfolder "$STAGING_DIR" -ov -format UDZO "$DMG_PATH"
rm -rf "$STAGING_DIR"

echo "🔏 [4/5] Ad-hoc signing DMG file..."
codesign --force --sign - "$DMG_PATH"
xattr -cr "$DMG_PATH"

echo "📋 [5/5] Copying signed app to dist-release and /Applications..."
rm -rf "dist-release/LunarQuest.app"
cp -R "$APP_PATH" "dist-release/LunarQuest.app"
rm -rf "/Applications/LunarQuest.app"
cp -R "$APP_PATH" "/Applications/LunarQuest.app"
xattr -cr "/Applications/LunarQuest.app"

echo "✅ [LunarQuest] DMG and Applications successfully ad-hoc signed and verified!"
