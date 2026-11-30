import * as GoogleAuth from '../../authentication/services/googleAuth';
import { ensureRootFolder } from '../folders/DriveFolderService';
import { DriveError } from '../types';

export type DriveAccessResult = 'ok' | 'offline' | 'permission_denied';

/**
 * Proves we can actually use Drive (not just that sign-in succeeded): users can untick the
 * Drive permission on Google's consent screen. Doubles as "create the resitDrive/ root folder".
 */
export async function verifyDriveAccess(): Promise<DriveAccessResult> {
  try {
    await ensureRootFolder();
    return 'ok';
  } catch (e) {
    if (!(e instanceof DriveError)) {
      throw e;
    }
    if (e.kind === 'network' || e.kind === 'server') {
      return 'offline';
    }
    if (e.kind !== 'permission' && e.kind !== 'auth') {
      throw e;
    }
  }

  // Permission/auth problem: ask for the Drive scope again, then re-check once.
  try {
    await GoogleAuth.requestDriveScope();
    await ensureRootFolder();
    return 'ok';
  } catch (e) {
    if (e instanceof DriveError && (e.kind === 'network' || e.kind === 'server')) {
      return 'offline';
    }
    return 'permission_denied';
  }
}
