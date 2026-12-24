#!/bin/sh
# Files the PDF renderer opens by path. A Worker has no disk: they ship as "Data" modules (wrangler.jsonc, rules).
set -e
cp node_modules/unicode-properties/data.trie .open-next/data.trie
mkdir -p .open-next/lib/pdf/fonts
cp lib/pdf/fonts/*.ttf .open-next/lib/pdf/fonts/
