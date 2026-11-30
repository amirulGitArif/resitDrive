import type { Migration } from './index';

export const migration002: Migration = {
  version: 2,
  name: 'app_settings',
  statements: [
    // Small key/value store for NON-secret app state (e.g. connected Google account id/email).
    // OAuth tokens are never stored here.
    `CREATE TABLE app_settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`,
  ],
};
