/**
 * Copy this file to `google.local.ts` (git-ignored) and fill in your own values.
 *   cp src/app/config/google.local.example.ts src/app/config/google.local.ts
 * Or run: ./scripts/setup-google-config.sh
 *
 * These are OAuth *client IDs* (public identifiers, not secrets). They are kept out of
 * git anyway so each environment (dev / staging / prod) can use its own. NEVER put a
 * client secret anywhere in this app.
 *
 * See docs/GOOGLE_SETUP.md for where to find each value.
 */

/** OAuth client of type "Web application". Required by the Google Sign-In module. */
export const GOOGLE_WEB_CLIENT_ID = '387324226705-lfr6kug26tsq1c1b9r3uuv4br0j1h60n.apps.googleusercontent.com';

/** OAuth client of type "iOS". Used on iOS only. */
export const GOOGLE_IOS_CLIENT_ID = '387324226705-agc30u6lsbh253auh36fdvgqtdkf4jq3.apps.googleusercontent.com';
