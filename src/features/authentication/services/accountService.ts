import { AppSettingsRepository, DriveFolderRepository } from '../../../database/repositories';
import type { AccountInfo } from '../types';

const KEY_ID = 'google_account_id';
const KEY_EMAIL = 'google_account_email';
const KEY_NAME = 'google_account_name';

/** Persists NON-secret account info so the app can show "connected as …" while offline. */
export const AccountService = {
  async loadPersisted(): Promise<AccountInfo | null> {
    const [id, email, name] = await Promise.all([
      AppSettingsRepository.get(KEY_ID),
      AppSettingsRepository.get(KEY_EMAIL),
      AppSettingsRepository.get(KEY_NAME),
    ]);
    return id && email ? { id, email, name } : null;
  },

  /** If a different Google account signs in, cached Drive folder IDs no longer apply. */
  async persist(account: AccountInfo): Promise<void> {
    const previousId = await AppSettingsRepository.get(KEY_ID);
    if (previousId && previousId !== account.id) {
      await DriveFolderRepository.clearCache();
    }
    await AppSettingsRepository.set(KEY_ID, account.id);
    await AppSettingsRepository.set(KEY_EMAIL, account.email);
    if (account.name) {
      await AppSettingsRepository.set(KEY_NAME, account.name);
    } else {
      await AppSettingsRepository.remove(KEY_NAME);
    }
  },

  /** Local only. Receipts (SQLite + images) and files in Drive are untouched. */
  async clear(): Promise<void> {
    await AppSettingsRepository.remove(KEY_ID);
    await AppSettingsRepository.remove(KEY_EMAIL);
    await AppSettingsRepository.remove(KEY_NAME);
    await DriveFolderRepository.clearCache();
  },
};
