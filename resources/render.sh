#!/usr/bin/env bash
# Re-render the app icon/splash PNGs from the editable SVGs in this folder.
# Requires Google Chrome (set CHROME to override the path).
set -euo pipefail
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="$DIR/../.tmp/chrome-render-assets"
rm -rf "$TMP"

render() {
  local html="$1" out="$2" size="$3"
  "$CHROME" --headless=new --no-sandbox --disable-gpu --hide-scrollbars --no-first-run \
    --allow-file-access-from-files --user-data-dir="$TMP" \
    --screenshot="$out" --window-size="$size,$size" "file://$html"
}

render "$DIR/icon.html" "$DIR/icon.png" 1024
render "$DIR/splash.html" "$DIR/splash.png" 2732
rm -rf "$TMP"
echo "Rendered resources/icon.png (1024x1024) and resources/splash.png (2732x2732)."
echo "Now run: npx @capacitor/assets generate --ios --android"
