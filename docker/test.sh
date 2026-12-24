#!/bin/sh
set -eu

node scripts/verify-site.mjs build "$VITE_SITE_URL" "$BUILD_REVISION"
node --test tests/audio-analysis.test.mjs
