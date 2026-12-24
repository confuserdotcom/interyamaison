#!/bin/sh
# Builds the site for Cloudflare Workers, with the changes the PDF needs. Nothing is uploaded.
#   TRIAL_INLINE_CSS=0 sh scripts/hosting/build-worker.sh   without the page's styles in its HTML
set -e
node_modules/.bin/opennextjs-cloudflare build
sh scripts/hosting/worker-files.sh
node scripts/hosting/patch-pdf.mjs
node_modules/.bin/opennextjs-cloudflare populateCache local
node_modules/.bin/wrangler deploy --dry-run | grep "Total Upload"
