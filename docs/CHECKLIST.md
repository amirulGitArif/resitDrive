# resitDrive development checklist

## Phase 1: Project Foundation
- [x] Folder structure (feature-based)
- [x] Theme (colors, spacing, typography)
- [x] Zustand stores (app init, auth stub)
- [x] SQLite adapter, versioned migrations, seed categories
- [x] Repositories: Category, Receipt, DriveFolder, UploadQueue
- [x] Navigation: splash -> welcome -> bottom tabs with central Capture button
- [x] Screens: Splash, Welcome, Home, Receipts, Capture (placeholder), Categories, Settings
- [x] Reusable components: Button, Card, Screen, StatCard, StateViews, Logo, Icon
- [ ] **Run on Android emulator/device (you)**
- [ ] **Run on iOS simulator/device (you)**
- [ ] **Verify SQLite adapter against installed op-sqlite version (you)**
- [ ] TypeScript passes (`npx tsc --noEmit`) (you)

## Phase 2: Google Integration
- [x] Setup docs for Google Cloud Console (docs/GOOGLE_SETUP.md)
- [x] Google Sign-In, drive.file scope only, separate iOS/Android config
- [x] No tokens stored by the app; fresh token per request; 401 retry once
- [x] Connection status, reconnect banner, disconnect (never deletes files)
- [x] Drive folder service (cache + search + create, no duplicates, stale-cache recovery)
- [x] resitDrive/ root + year/category folders
- [x] Sample image upload (connection test)
- [ ] **Create OAuth clients, fill google.local.ts (you)**
- [ ] **Run docs/PHASE2_TEST.md on Android and iOS (you)**
- [ ] TypeScript passes (`npx tsc --noEmit`) (you)

## Phase 3: Receipt Capture
## Phase 4: Google Drive Upload and Queue
## Phase 5: Receipt Management
## Phase 6: Testing and Stabilization
