import { create } from 'zustand';
import { AccountService } from '../features/authentication/services/accountService';
import * as GoogleAuth from '../features/authentication/services/googleAuth';
import { AuthFlowError } from '../features/authentication/services/googleAuth';
import type { AccountInfo, AuthStatus } from '../features/authentication/types';
import { setAuthFailureHandler } from '../features/drive/auth/driveClient';
import { verifyDriveAccess } from '../features/drive/auth/verifyDriveAccess';

export type { AuthStatus };

interface AuthState {
  status: AuthStatus;
  account: AccountInfo | null;
  isBusy: boolean;
  /** Last sign-in problem, shown inline (not via Alert: Android may have no Activity yet). */
  authError: string | null;
  /** Informational message (e.g. after disconnect). */
  notice: string | null;

  restoreSession: () => Promise<void>;
  signIn: () => Promise<void>;
  disconnect: () => Promise<void>;
  /** Drive rejected our credentials: keep the app usable, ask to reconnect. */
  markReauthRequired: () => void;
  /** Dev-only helper used by the Phase 1 "Skip" button. */
  setStatus: (status: AuthStatus) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'unknown',
  account: null,
  isBusy: false,
  authError: null,
  notice: null,

  restoreSession: async () => {
    try {
      const result = await GoogleAuth.restore();
      if (result.kind === 'signedIn') {
        await AccountService.persist(result.account);
        set({ status: 'signedIn', account: result.account });
      } else if (result.kind === 'unverified') {
        // Probably offline: trust the previously connected account so local use still works.
        const persisted = await AccountService.loadPersisted();
        set(persisted ? { status: 'signedIn', account: persisted } : { status: 'signedOut' });
      } else {
        set({ status: 'signedOut', account: null });
      }
    } catch {
      set({ status: 'signedOut', account: null });
    }
  },

  signIn: async () => {
    if (get().isBusy) {
      return;
    }
    set({ isBusy: true, authError: null, notice: null });
    try {
      const result = await GoogleAuth.signIn();
      if (result.kind === 'cancelled') {
        set({ isBusy: false });
        return;
      }
      await AccountService.persist(result.account);

      // Confirm Drive really works and create the resitDrive/ root folder.
      let access: 'ok' | 'offline' | 'permission_denied' = 'offline';
      try {
        access = await verifyDriveAccess();
      } catch {
        access = 'offline'; // unexpected Drive error: don't block sign-in; folders are created lazily
      }

      if (access === 'permission_denied') {
        set({
          status: 'reauthRequired',
          account: result.account,
          isBusy: false,
          authError:
            'Drive access was not granted. Reconnect and allow resitDrive to manage the files it creates.',
        });
      } else {
        set({ status: 'signedIn', account: result.account, isBusy: false });
      }
    } catch (e) {
      set({
        isBusy: false,
        authError: e instanceof AuthFlowError ? e.message : 'Could not sign in. Please try again.',
      });
    }
  },

  disconnect: async () => {
    set({ isBusy: true, authError: null, notice: null });
    const { revoked } = await GoogleAuth.disconnect();
    try {
      await AccountService.clear();
    } catch {
      // local cleanup failure is non-fatal
    }
    set({
      status: 'signedOut',
      account: null,
      isBusy: false,
      notice: revoked
        ? 'Google account disconnected. Your receipts on this phone and in Google Drive were not deleted.'
        : "Signed out on this phone, but access couldn't be removed at Google (offline?). You can remove it at myaccount.google.com/permissions. Nothing was deleted.",
    });
  },

  markReauthRequired: () => {
    // Only meaningful for an established session (not mid sign-in).
    if (get().status === 'signedIn') {
      set({ status: 'reauthRequired' });
    }
  },

  setStatus: status => set({ status }),
}));

// Let the Drive client tell us when credentials are no longer usable.
setAuthFailureHandler(() => useAuthStore.getState().markReauthRequired());
