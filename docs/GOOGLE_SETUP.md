# Google Cloud setup for resitDrive

Menu names in Google Cloud Console change from time to time (the OAuth screens are now
grouped under "Google Auth Platform"). If a label differs, look for the equivalent.

You do NOT need Firebase. You do NOT need (and must never embed) a client secret.

## 1. Create a project and enable the Drive API
1. https://console.cloud.google.com -> create a project (e.g. `resitDrive`).
2. APIs & Services -> Library -> search "Google Drive API" -> **Enable**.

## 2. Configure the consent screen
1. Google Auth Platform / OAuth consent screen -> User type **External**.
2. App name `resitDrive`, support email, developer contact email.
3. Scopes -> add `.../auth/drive.file` ("See, edit, create and delete only the specific
   Google Drive files you use with this app"). Do NOT add the broader `drive` scope.
   At the time of writing Google classes `drive.file` as a non-sensitive scope; the console
   tells you if your setup needs verification.
4. While publishing status is **Testing**, add your Google account under **Test users**.
   Note: external apps left in Testing can have sign-ins expire after about 7 days, so you
   may be asked to reconnect weekly. Move to **In production** when you are ready for
   real users.

## 3. Create three OAuth clients (APIs & Services -> Credentials -> Create credentials -> OAuth client ID)

### a) Web application  (needed by the Google Sign-In module on BOTH platforms)
- Type: Web application. No redirect URIs needed.
- Copy the **Client ID** -> `GOOGLE_WEB_CLIENT_ID`.

### b) Android
- Type: Android. Package name: `com.resitdrive.app` (check `applicationId` in
  `android/app/build.gradle`; they must match exactly).
- SHA-1 of the signing key you build with. For the debug build:

      keytool -list -v -keystore android/app/debug.keystore \
        -alias androiddebugkey -storepass android -keypass android

  Use the **SHA-1** line (not SHA-256). Alternatively run
  `npx @react-native-google-signin/config-doctor` against a running emulator/APK.
- Nothing from this client goes in code; Google matches it by package name + SHA-1.
- Later you need a separate entry (or client) for the **release** keystore and for the
  **Play App Signing** key from Play Console.

### c) iOS
- Type: iOS. Bundle ID: must equal the bundle identifier in Xcode (Target -> Signing &
  Capabilities). The RN template may leave it as `org.reactjs.native.example.resitDrive`;
  set it to `com.resitdrive.app` in Xcode BEFORE creating this client.
- Copy the **Client ID** -> `GOOGLE_IOS_CLIENT_ID`.
- Copy the **iOS URL scheme** (reversed client ID, looks like
  `com.googleusercontent.apps.123456-abcdef`) for the next step.

## 4. Put the IDs in the app (not committed to git)

    ./scripts/setup-google-config.sh
    # then edit src/app/config/google.local.ts

## 5. iOS: register the URL scheme
Xcode -> Target resitDrive -> Info -> URL Types -> **+** -> paste the reversed client ID
into **URL Schemes**. Or in `ios/resitDrive/Info.plist`:

    <key>CFBundleURLTypes</key>
    <array>
      <dict>
        <key>CFBundleURLSchemes</key>
        <array>
          <string>com.googleusercontent.apps.YOUR_REVERSED_CLIENT_ID</string>
        </array>
      </dict>
    </array>

Then `cd ios && bundle exec pod install`. If CocoaPods complains that `GoogleUtilities` or
`RecaptchaInterop` "do not define modules", add these two lines inside your app target in
`ios/Podfile` (no versions): 

    pod 'GoogleUtilities', :modular_headers => true
    pod 'RecaptchaInterop', :modular_headers => true

## 6. Rebuild the native apps
JS reload is not enough after native changes: `yarn android` / `yarn ios`.

## Troubleshooting
| Symptom | Likely cause |
|---|---|
| `DEVELOPER_ERROR` / sign-in works only in debug or only in release | SHA-1 of the signing key in use is not registered on the Android client, or package name differs |
| Sign-in sheet never returns on iOS / app crashes on sign-in | URL scheme missing or wrong in Info.plist |
| "Access blocked: app has not completed verification" | Your account is not in Test users while status is Testing |
| Welcome screen says client IDs are not configured | `google.local.ts` still has the YOUR_ placeholders |
| Test button says "Drive permission was not granted" | The Drive permission was unticked on consent; tap Reconnect and allow it |
