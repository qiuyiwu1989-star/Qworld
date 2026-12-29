#!/bin/sh
# Test-only fallback for Chromium headless shell when a separate GPU process
# cannot create a WebGL context. Keep all fixture and browser flags intact.
set -eu
exec "${YIVERSE_TEST_CHROMIUM:?Run through scripts/verify.mjs}" --in-process-gpu "$@"
