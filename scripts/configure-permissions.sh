#!/usr/bin/env bash
# Adds camera / photo-library permissions if they are missing. Idempotent.
# Review the result afterwards with:  git diff ios android
set -euo pipefail

CAMERA_TEXT="resitDrive uses the camera to photograph your receipts."
PHOTOS_TEXT="resitDrive lets you import receipt photos from your photo library."

# ---------- iOS ----------
PLIST=$(ls ios/*/Info.plist 2>/dev/null | grep -v Pods | head -n 1 || true)
if [ -n "$PLIST" ] && [ -x /usr/libexec/PlistBuddy ]; then
  add_key () {
    if /usr/libexec/PlistBuddy -c "Print :$1" "$PLIST" >/dev/null 2>&1; then
      echo "iOS: $1 already present"
    else
      /usr/libexec/PlistBuddy -c "Add :$1 string $2" "$PLIST"
      echo "iOS: added $1"
    fi
  }
  add_key NSCameraUsageDescription "$CAMERA_TEXT"
  add_key NSPhotoLibraryUsageDescription "$PHOTOS_TEXT"
else
  echo "iOS: Info.plist or PlistBuddy not found - add NSCameraUsageDescription and NSPhotoLibraryUsageDescription manually."
fi

# ---------- Android ----------
MANIFEST=android/app/src/main/AndroidManifest.xml
if [ -f "$MANIFEST" ]; then
  python3 - "$MANIFEST" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
add = []
if 'android.permission.CAMERA' not in s:
    add.append('    <uses-permission android:name="android.permission.CAMERA" />')
if 'android.hardware.camera"' not in s:
    add.append('    <uses-feature android:name="android.hardware.camera" android:required="false" />')
if add:
    s = s.replace("<application", "\n".join(add) + "\n\n    <application", 1)
    open(p, "w", encoding="utf-8").write(s)
    print("Android: added", len(add), "manifest entr" + ("y" if len(add) == 1 else "ies"))
else:
    print("Android: camera permission/feature already present")
PY
else
  echo "Android: manifest not found at $MANIFEST"
fi
