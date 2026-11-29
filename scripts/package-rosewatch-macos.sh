#!/usr/bin/env bash
# Package signed macOS universal .app.tar.gz (auto-updater) and .dmg release artifacts
# for KuroCat-Rosewatch (Rosewatch + Mad Hatter Nailong).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${1:-$ROOT_DIR/artifacts}"
APP_PATH="${2:-$ROOT_DIR/src-tauri/target/universal-apple-darwin/release/bundle/macos/KuroCat.app}"

VERSION="$(node -e "console.log(require('$ROOT_DIR/package.json').version)")"
if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "error: expected three-part semver in package.json, got '$VERSION'" >&2
  exit 1
fi

if [[ ! -d "$APP_PATH" ]]; then
  # Fall back to single-architecture local build bundle if universal target was not requested
  FALLBACK_APP="$ROOT_DIR/src-tauri/target/release/bundle/macos/KuroCat.app"
  if [[ -d "$FALLBACK_APP" ]]; then
    APP_PATH="$FALLBACK_APP"
  else
    echo "error: KuroCat.app not found at $APP_PATH or $FALLBACK_APP" >&2
    exit 1
  fi
fi

mkdir -p "$OUT_DIR"

# Sign with configured CI/Keychain certificate (or ad hoc fallback) and verify
"$ROOT_DIR/scripts/macos-codesign.sh" sign "$APP_PATH"
REQ="$("$ROOT_DIR/scripts/macos-codesign.sh" requirement "$APP_PATH")"

TAR_NAME="KuroCat-Rosewatch-v${VERSION}-macos-universal.app.tar.gz"
DMG_NAME="KuroCat-Rosewatch-v${VERSION}-macos-universal.dmg"
TAR_PATH="$OUT_DIR/$TAR_NAME"
DMG_PATH="$OUT_DIR/$DMG_NAME"

# 1) Create updater-ready .app.tar.gz (matches src-tauri/src/updater.rs select_asset)
tar -czf "$TAR_PATH" -C "$(dirname "$APP_PATH")" "$(basename "$APP_PATH")"
"$ROOT_DIR/scripts/macos-codesign.sh" verify-artifact "$TAR_PATH" "$REQ"

# 2) Create drag-to-Applications .dmg
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR"' EXIT
cp -R "$APP_PATH" "$STAGE_DIR/KuroCat.app"
ln -s /Applications "$STAGE_DIR/Applications"
rm -f "$DMG_PATH"
hdiutil create \
  -volname "KuroCat Rosewatch v${VERSION}" \
  -srcfolder "$STAGE_DIR" \
  -ov \
  -format UDZO \
  "$DMG_PATH" >/dev/null
"$ROOT_DIR/scripts/macos-codesign.sh" verify-artifact "$DMG_PATH" "$REQ"

echo "Packaged macOS artifacts:"
ls -lh "$TAR_PATH" "$DMG_PATH"
