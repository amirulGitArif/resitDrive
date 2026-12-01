import type { Migration } from './index';

export const migration003: Migration = {
  version: 3,
  name: 'upload_queue_sync',
  statements: [
    // Pre-generated Drive file ID: makes retries idempotent (a repeated create returns 409
    // instead of a duplicate file).
    'ALTER TABLE upload_queue ADD COLUMN reserved_file_id TEXT',
    // Resumable upload session. The session URI acts as a credential: never log it.
    'ALTER TABLE upload_queue ADD COLUMN session_uri TEXT',
    'ALTER TABLE upload_queue ADD COLUMN session_created_at TEXT',
    // Exponential backoff: do not retry before this time (ISO string).
    'ALTER TABLE upload_queue ADD COLUMN next_attempt_at TEXT',
  ],
};
