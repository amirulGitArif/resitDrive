#!/usr/bin/env bash
# Run from the root of your resitDrive project, after copying the Phase 3 overlay in.
set -euo pipefail

# vision-camera v5 (Nitro rewrite) | nitro-modules + nitro-image (required peers; image
# rotate/crop/resize/compress/save) | pogodin fs (maintained RNFS fork) | image-picker
# (gallery) | react-hook-form (details form)
PKGS=(
  react-native-vision-camera
  react-native-nitro-modules
  react-native-nitro-image
  @dr.pogodin/react-native-fs
  react-native-image-picker
  react-hook-form
)

if [ -f yarn.lock ]; then
  yarn add "${PKGS[@]}"
else
  npm install "${PKGS[@]}"
fi

if [[ "$(uname)" == "Darwin" ]]; then
  (cd ios && bundle exec pod install)
fi

echo
echo "Packages installed. Check the output above for PEER DEPENDENCY warnings and send them to me."
echo "Next: ./scripts/configure-permissions.sh   (then rebuild: yarn android / yarn ios)"
