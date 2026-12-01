#!/usr/bin/env bash
# Run from the root of your resitDrive project, after copying the Phase 4 overlay in.
set -euo pipefail

if [ -f yarn.lock ]; then
  yarn add @react-native-community/netinfo
else
  npm install @react-native-community/netinfo
fi

if [[ "$(uname)" == "Darwin" ]]; then
  (cd ios && bundle exec pod install)
fi

echo
echo "Installed. Send me any PEER DEPENDENCY warnings."
echo "Next: npx tsc --noEmit, then rebuild: yarn ios / yarn android (JS reload is NOT enough)."
