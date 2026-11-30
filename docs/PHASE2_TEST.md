# Phase 2: install and test

## 1. Install
Copy the overlay into your project (it only contains new/changed files):

    cp -R src docs scripts /path/to/resitDrive/
    cd /path/to/resitDrive
    ./scripts/install-phase2.sh
    ./scripts/setup-google-config.sh        # then complete docs/GOOGLE_SETUP.md
    npx tsc --noEmit                        # paste any errors back to me
    yarn android      # and later: yarn ios

The app runs a database migration (v2) on first launch; existing receipts are kept.

## 2. Manual test script (Android first, then iOS)
1.  Fresh launch -> Welcome. With placeholder IDs it says IDs are not configured.
2.  With real IDs: "Sign in with Google" -> account picker -> consent mentions Drive files
    created with this app. You land on Home (no banner).
3.  In Google Drive (web): a `resitDrive` folder exists in My Drive.
4.  Settings: Status "Connected", your email, Drive folder `resitDrive/`.
5.  Tap "Test Google Drive connection": success message. In Drive you now have
    `resitDrive/<year>/Other/resitDrive-connection-test.png` (opens, blue receipt image).
6.  Tap the test again: "already there". No duplicate file or folder in Drive.
7.  Force-quit and reopen: lands in the app (no sign-in prompt); Settings still Connected.
8.  Duplicate-folder check: Android Settings -> App info -> Storage -> Clear storage,
    reopen, sign in, run the test. Drive must still show ONE `resitDrive` folder
    (the app found the existing one instead of creating another).
9.  Stale-cache check: in Drive, move the `Other` folder to trash, run the test again:
    a new `Other` folder and test file are created; no error.
10. Offline: airplane mode, force-quit, reopen: you reach Home still "Connected"; the test
    button reports a connection problem (no crash).
11. Revoked: remove resitDrive at https://myaccount.google.com/permissions, reopen and tap
    the test. Expected: the "Reconnect needed" banner on Home / Settings (or Welcome),
    never a crash. Reconnect restores everything.
12. Disconnect: Settings -> Disconnect -> confirm dialog -> Welcome shows a notice. Files in
    Drive are untouched. Sign in again; still ONE `resitDrive` folder.
13. Logs: search the Metro/Logcat/Xcode output for `ya29` or `Bearer`: there must be none.

## 3. What is NOT done yet (by design)
- Receipt upload pipeline, resumable uploads, queue and retries (Phase 4).
- Deleting Drive files (Phase 5, always explicit).
- After "Disconnect" the Welcome screen is shown, so local receipts are hidden until you
  sign in again (they are not deleted). Tell me if you want local-only use instead.
