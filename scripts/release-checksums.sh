#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR"

VERSION="$(tr -d '[:space:]' < VERSION)"
FILES=(
  "VERSION"
  "server.mjs"
  "start.sh"
  "start.bat"
  "TrillFlix.command"
  "mcp/server.mjs"
  "lib/scoring.mjs"
  "lib/storage.mjs"
  "lib/tmdb.mjs"
  "lib/launcher.mjs"
  "public/index.html"
  "public/styles.css"
  "public/app.js"
  "public/qr.js"
)

if command -v shasum >/dev/null 2>&1; then
  HASH_CMD=(shasum -a 256)
else
  HASH_CMD=(sha256sum)
fi

"${HASH_CMD[@]}" "${FILES[@]}" > SHA256SUMS.txt
echo "✓ Generated SHA256SUMS.txt for TrillFlix v${VERSION}"
cat SHA256SUMS.txt
echo ""
echo "Verify locally with:  shasum -a 256 -c SHA256SUMS.txt"
echo "Publish these hashes on https://trillionxlabs.com alongside GitHub Release v${VERSION}."
