#!/usr/bin/env bash
# Run from the root of your resitDrive project, after copying the Phase 2 overlay in.
set -euo pipefail

if [ -f yarn.lock ]; then
  yarn add axios @react-native-google-signin/google-signin
else
  npm install axios @react-native-google-signin/google-signin
fi

if [[ "$(uname)" == "Darwin" ]]; then
  (cd ios && bundle exec pod install)
fi

echo "Done. Next: ./scripts/setup-google-config.sh, then follow docs/GOOGLE_SETUP.md"
