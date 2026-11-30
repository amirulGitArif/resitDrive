# Phase 3: install and test

## 1. Install
Copy the overlay into your project (new and changed files only):

    cp -R src docs scripts /path/to/resitDrive/
    cd /path/to/resitDrive
    ./scripts/install-phase3.sh            # paste any PEER DEPENDENCY warnings back to me
    ./scripts/configure-permissions.sh     # then review: git diff ios android
    npx tsc --noEmit                       # paste any errors back to me
    yarn ios      # rebuild native apps; a JS reload is NOT enough
    yarn android

Requirements to know about:
- VisionCamera v5 and NitroImage need the **New Architecture** (default in current React
  Native; check `newArchEnabled=true` in `android/gradle.properties` if the app crashes on
  the camera screen).
- Test the camera on a **real phone**. The iOS simulator has no camera (use Gallery import there);
  Android emulator cameras are unreliable.
- Android (minSdk below 30): if the gallery picker looks old-style, add
  `implementation("androidx.activity:activity:1.9.+")` to `android/app/build.gradle`
  dependencies (react-native-image-picker docs).
- Existing receipts and Phase 1/2 data are untouched. No database migration in this phase.

## 2. Manual test script
Camera and permissions
1.  Tap the blue + (and the Home "Capture receipt" button): full-screen camera opens,
    permission prompt appears. Deny it: you see "Camera access needed" with
    Allow / Open Settings / gallery options (no crash). Grant it in Settings: camera works.
2.  Flash button appears only on devices with a flash and cycles OFF > AUTO > ON.
3.  Take 3 photos in a row: the "Done (3)" button appears; no duplicate or missing shots.

Review (rotate / crop / retake)
4.  Tap Done: Review shows photo 1 upright (NOT sideways or upside down). If it is rotated,
    tell me the phone/OS, it is an orientation fix in one file.
5.  "Rotate right" turns the picture CLOCKWISE. If it turns the other way, swap
    ROTATE_RIGHT_DEGREES / ROTATE_LEFT_DEGREES in imageProcessing.ts (or tell me).
6.  Crop: drag the four corner handles and the box; Apply crop. The result matches the box
    you drew (compare edges). In the Metro log you will see `[crop] argument mode: xywh`
    or `ltrb`: send me that line so I can pin it.
7.  Retake: removes that photo and returns to the camera; the others are still counted.

Details form and saving
8.  Continue: form shows the image thumbnail. Save with nothing filled in: errors for
    Category (required). Date defaults to today and is editable (future dates disabled).
9.  Change the date to 2025: Tax year follows it (until you edit Tax year yourself).
10. Amount: "250" and "RM 1,250.50" are accepted; "12.345" and "abc" show an error.
11. Save: with 3 photos you go to the next photo's Review; after the last you land on the
    Receipts tab with all three listed with thumbnails, status "Pending".
12. Home: Receipts saved and Total amount reflect only the entered amounts; Pending uploads
    equals the number of new receipts (uploading itself arrives in Phase 4).
13. Double-tap "Save receipt" quickly: exactly ONE receipt is created.

Persistence and safety
14. Force-quit and reopen: receipts and thumbnails are still there (stored privately in
    the app; the database keeps a relative path so it survives app updates).
15. Gallery import: choose several photos at once: each becomes a photo to review. A HEIC
    photo (iPhone) works. An Android gallery photo taken in portrait is upright (if not, tell me).
16. Airplane mode: capture and save a receipt: works fully offline.
17. Close (X) with unsaved photos: confirm dialog; Discard removes them. Android back button
    does the same.
18. File size: a typical saved receipt should be roughly 300-800 KB and still readable when
    zoomed in. Tell me if text looks blurry or files are too large and I will tune
    FINAL_MAX_SIDE / FINAL_QUALITY (imageProcessing.ts).

## 3. Not in this phase (by design)
- Perspective correction (brief says "if supported"; no library I verified offers it).
- Uploading to Drive, retries, queue processing (Phase 4). Receipts are saved as "Pending"
  with an upload-queue entry already created for Phase 4 to pick up.
- Tapping a receipt for details, editing, deleting (Phase 5).
- "Delete local image after upload" is deliberately not implemented; images are kept.
