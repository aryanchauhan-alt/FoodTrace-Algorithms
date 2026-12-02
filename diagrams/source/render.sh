#!/usr/bin/env bash
# Renders an SVG to PNG (and optionally a PDF page) with headless Chrome. Usage: render.sh file.svg W H [pdf-page-css-size]
set -euo pipefail
SVG=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); W=$2; H=$3; PAGE=${4:-}
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP=$(mktemp -d)
cat > "$TMP/page.html" <<HTML
<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;background:#fff}
img{display:block;width:${W}px;height:${H}px}
@page{size:${PAGE:-${W}px ${H}px};margin:0}
@media print{img{width:100vw;height:auto}}
</style></head><body><img src="file://$SVG"></body></html>
HTML
"$CHROME" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files --force-device-scale-factor=1 \
  --window-size=$W,$H --screenshot="${SVG%.svg}.png" "file://$TMP/page.html" >/dev/null 2>&1
if [ -n "$PAGE" ]; then
  "$CHROME" --headless=new --disable-gpu --allow-file-access-from-files --no-pdf-header-footer \
    --print-to-pdf="${SVG%.svg}.pdf" "file://$TMP/page.html" >/dev/null 2>&1
fi
rm -rf "$TMP"
echo "rendered ${SVG%.svg}.png${PAGE:+ and .pdf}"
