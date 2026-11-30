import { queryOne, run } from '../client';
import { nowISO } from '../../utils/date';

/** Non-secret key/value settings. Never put tokens or credentials here. */
export const AppSettingsRepository = {
  async get(key: string): Promise<string | null> {
    const row = await queryOne<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [
      key,
    ]);
    return row ? row.value : null;
  },

  async set(key: string, value: string): Promise<void> {
    await run(
      `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [key, value, nowISO()],
    );
  },

  async remove(key: string): Promise<void> {
    await run('DELETE FROM app_settings WHERE key = ?', [key]);
  },
};
