# Phase 4: install and test

## 1. Install
Copy the overlay into your project (new and changed files only):

    cp -R src docs scripts /path/to/resitDrive/
    cd /path/to/resitDrive
    ./scripts/install-phase4.sh        # adds @react-native-community/netinfo; pod install
    npx tsc --noEmit                   # paste any errors back to me
    yarn ios      # rebuild native apps; a JS reload is NOT enough
    yarn android

A database migration (v3) runs automatically on first launch. Your existing receipts are kept.
Receipts you saved in Phase 3 are already "Pending" with a queue entry: they upload as soon as
the app is open, online and connected to Google (this is the first real test).

Prerequisite: Phase 2 works (you can sign in and the Settings "Test Google Drive connection"
succeeds).

## 2. Manual test script

Happy path
1.  Open the app while connected to Google and online. Home shows "Uploading to Google
    Drive… NN%" and then the card disappears. Receipts show "Synced".
2.  In Google Drive (web) open resitDrive/<year>/<Category>/. Each receipt is there, opens,
    and matches the photo (right way up, readable).
3.  File names follow the pattern:
    - merchant + amount:  2026-11-26_Medical_KPJ-Healthcare_250.00.jpg
    - otherwise:          2026-11-26_Medical_Receipt_001.jpg
    - two identical receipts: the second ends in _2 (no two files share a name).
4.  Capture a new receipt: it starts uploading by itself within a second or two.

Offline
5.  Airplane mode ON. Capture and save 2 receipts. Home shows "Waiting for connection"
    (status "Pending"). Nothing is lost.
6.  Airplane mode OFF (do not touch the app): the queue starts by itself and both upload.

Interruption (the important one: no duplicates)
7.  Capture a receipt and, while "Uploading… NN%" shows, turn on airplane mode (or force-quit
    the app). Reopen/reconnect. Result: the receipt ends up "Synced" and Drive contains
    EXACTLY ONE file for it. Repeat 3 times. Check Drive each time for a second copy.
8.  Slow network: with a network throttle (iOS: Developer > Network Link Conditioner, Android
    emulator: network speed), upload a receipt. Progress moves steadily and it completes.

Authorization
9.  Remove resitDrive at https://myaccount.google.com/permissions, relaunch the app and
    capture a receipt. Expected: the "Reconnect" banner, the receipt stays "Pending" (NOT
    failed). Tap Reconnect and sign in: pending receipts upload by themselves.
10. Settings > Disconnect: queued receipts stay on the phone; uploads stop until you reconnect.

Folders
11. In Drive, move resitDrive/<year>/<Category> to the trash, then capture a receipt of that
    category: the folder is recreated and the upload succeeds.

Manual controls
12. Settings > "Google Drive sync" shows status and counts. "Sync now" works. If any upload
    failed, "Retry failed uploads" appears and re-queues them.

Safety
13. Search the Metro/Logcat/Xcode logs for `upload_id`, `ya29` and `Bearer`: none may appear.
    Failures only print a short code, e.g. `[sync] upload failed: network`.
14. Local images are never deleted by uploading. Receipts keep their thumbnails after sync.

## 3. By design / not in this phase
- Uploads run in the foreground (app open, or returning to it). iOS and Android may pause
  the app in the background, so an upload can pause and simply continues on return. Platform
  background tasks are planned as an enhancement in Phase 6.
- Local images are kept after upload (no automatic deletion). An explicit "free up space"
  option can come later.
- Editing a receipt after upload (rename/move in Drive) and deleting are Phase 5 and will
  always be explicit.
- If you switch Google accounts, receipts still waiting upload to the NEW account's Drive.
- Not testable on demand: "storage full" (shows a clear message, needs a manual retry) and
  Drive 5xx outages (retried with 30s / 2m / 10m / 30m / 1h backoff, then "failed").
