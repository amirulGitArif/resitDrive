import { Platform } from 'react-native';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from './google.local';

/** Minimum scope: only files created or opened by this app. Never request full Drive access. */
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export const googleConfig = {
  webClientId: GOOGLE_WEB_CLIENT_ID,
  iosClientId: GOOGLE_IOS_CLIENT_ID,
  scopes: [DRIVE_FILE_SCOPE],
};

const isPlaceholder = (v: string | undefined) => !v || v.includes('YOUR_');

/** Android needs the Web client ID; iOS needs the Web client ID and the iOS client ID. */
export function isGoogleConfigured(): boolean {
  if (isPlaceholder(googleConfig.webClientId)) {
    return false;
  }
  if (Platform.OS === 'ios' && isPlaceholder(googleConfig.iosClientId)) {
    return false;
  }
  return true;
}
