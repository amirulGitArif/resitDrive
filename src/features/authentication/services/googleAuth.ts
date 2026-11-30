/**
 * Thin wrapper around @react-native-google-signin/google-signin ("Original" API).
 *
 * Token policy: this app NEVER stores OAuth tokens. The native Google SDKs hold the
 * credentials (iOS Keychain / Android account store). We ask the SDK for a fresh access
 * token before each Drive request via getAccessToken(). Tokens are never logged.
 */
import {
  GoogleSignin,
  isErrorWithCode,
  isNoSavedCredentialFoundResponse,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { DRIVE_FILE_SCOPE, googleConfig, isGoogleConfigured } from '../../../app/config/google';
import { withTimeout } from '../../../utils/async';
import type { AccountInfo } from '../types';

export type AuthErrorKind =
  | 'not_configured'
  | 'in_progress'
  | 'play_services'
  | 'network'
  | 'misconfigured'
  | 'unknown';

export class AuthFlowError extends Error {
  readonly kind: AuthErrorKind;
  constructor(kind: AuthErrorKind, message: string) {
    super(message);
    this.name = 'AuthFlowError';
    this.kind = kind;
  }
}

const SILENT_SIGN_IN_TIMEOUT_MS = 6000;

let configured = false;

export function configureGoogleSignIn(): void {
  if (configured) {
    return;
  }
  if (!isGoogleConfigured()) {
    throw new AuthFlowError(
      'not_configured',
      'Google client IDs are not set. See docs/GOOGLE_SETUP.md.',
    );
  }
  GoogleSignin.configure({
    webClientId: googleConfig.webClientId,
    iosClientId: googleConfig.iosClientId,
    scopes: googleConfig.scopes,
  });
  configured = true;
}

function toAccount(user: { id: string; email: string; name: string | null }): AccountInfo {
  return { id: user.id, email: user.email, name: user.name ?? null };
}

function mapError(e: unknown): AuthFlowError {
  if (e instanceof AuthFlowError) {
    return e;
  }
  if (isErrorWithCode(e)) {
    const code = String(e.code);
    const text = `${code} ${e.message ?? ''}`;
    if (__DEV__) {
      console.warn('[auth] sign-in error code:', code); // code only; never tokens
    }
    if (code === statusCodes.IN_PROGRESS) {
      return new AuthFlowError('in_progress', 'Sign-in is already in progress.');
    }
    if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return new AuthFlowError(
        'play_services',
        'Google Play Services is missing or out of date on this device.',
      );
    }
    if (/DEVELOPER_ERROR/i.test(text) || code === '10') {
      return new AuthFlowError(
        'misconfigured',
        'Google Sign-In is misconfigured (check SHA-1 / client IDs). See docs/GOOGLE_SETUP.md.',
      );
    }
    if (/NETWORK_ERROR/i.test(text) || code === '7') {
      return new AuthFlowError('network', 'No connection. Check your internet and try again.');
    }
  }
  return new AuthFlowError('unknown', 'Could not sign in with Google. Please try again.');
}

export type SignInResult =
  | { kind: 'success'; account: AccountInfo }
  | { kind: 'cancelled' };

export async function signIn(): Promise<SignInResult> {
  configureGoogleSignIn();
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (isSuccessResponse(response)) {
      return { kind: 'success', account: toAccount(response.data.user) };
    }
    return { kind: 'cancelled' };
  } catch (e) {
    throw mapError(e);
  }
}

export type RestoreResult =
  | { kind: 'signedIn'; account: AccountInfo }
  | { kind: 'signedOut' }
  /** Could not confirm (e.g. offline). Caller may fall back to the persisted account. */
  | { kind: 'unverified' };

export async function restore(): Promise<RestoreResult> {
  configureGoogleSignIn();
  if (!GoogleSignin.hasPreviousSignIn()) {
    return { kind: 'signedOut' };
  }
  try {
    const response = await withTimeout(GoogleSignin.signInSilently(), SILENT_SIGN_IN_TIMEOUT_MS);
    if (isSuccessResponse(response)) {
      return { kind: 'signedIn', account: toAccount(response.data.user) };
    }
    if (isNoSavedCredentialFoundResponse(response)) {
      return { kind: 'signedOut' };
    }
    return { kind: 'signedOut' };
  } catch {
    return { kind: 'unverified' };
  }
}

/** Fresh access token (the SDK refreshes/renews it as needed). Do not log or persist. */
export async function getAccessToken(): Promise<string> {
  configureGoogleSignIn();
  const tokens = await GoogleSignin.getTokens();
  return tokens.accessToken;
}

/** Drop a token the server rejected (401) so the next getAccessToken() is fresh. Android only. */
export async function invalidateToken(accessToken: string): Promise<void> {
  await GoogleSignin.clearCachedAccessToken(accessToken);
}

/** Ask again for the Drive scope (e.g. user unticked it on the consent screen). */
export async function requestDriveScope(): Promise<void> {
  configureGoogleSignIn();
  await GoogleSignin.addScopes({ scopes: [DRIVE_FILE_SCOPE] });
}

/**
 * Disconnect this Google account from the app. Revokes the app's access (best effort; needs
 * network) and signs out locally. Does NOT delete anything in Google Drive or on the device.
 */
export async function disconnect(): Promise<{ revoked: boolean }> {
  let revoked = false;
  try {
    await GoogleSignin.revokeAccess();
    revoked = true;
  } catch {
    // offline or already revoked; fall through to local sign-out
  }
  try {
    await GoogleSignin.signOut();
  } catch {
    // ignore
  }
  return { revoked };
}
