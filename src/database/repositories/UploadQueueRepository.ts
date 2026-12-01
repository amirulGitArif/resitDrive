import { query, queryOne, run } from '../client';
import { nowISO } from '../../utils/date';
import { uuid } from '../../utils/uuid';
import type { UploadQueueItem, UploadStatus, UploadSummary } from '../../types';

interface QueueRow {
  id: string;
  receipt_id: string;
  status: UploadStatus;
  retry_count: number;
  last_error: string | null;
  reserved_file_id: string | null;
  session_uri: string | null;
  session_created_at: string | null;
  next_attempt_at: string | null;
  created_at: string;
  updated_at: string;
}

const toItem = (r: QueueRow): UploadQueueItem => ({
  id: r.id,
  receiptId: r.receipt_id,
  status: r.status,
  retryCount: Number(r.retry_count),
  lastError: r.last_error,
  reservedFileId: r.reserved_file_id,
  sessionUri: r.session_uri,
  sessionCreatedAt: r.session_created_at,
  nextAttemptAt: r.next_attempt_at,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const UploadQueueRepository = {
  /** No-op if the receipt already has a job (UNIQUE receipt_id prevents duplicates). */
  async enqueue(receiptId: string): Promise<void> {
    const now = nowISO();
    await run(
      `INSERT OR IGNORE INTO upload_queue
        (id, receipt_id, status, retry_count, created_at, updated_at)
       VALUES (?, ?, 'pending', 0, ?, ?)`,
      [uuid(), receiptId, now, now],
    );
  },

  async getById(id: string): Promise<UploadQueueItem | null> {
    const row = await queryOne<QueueRow>('SELECT * FROM upload_queue WHERE id = ?', [id]);
    return row ? toItem(row) : null;
  },

  async getByReceiptId(receiptId: string): Promise<UploadQueueItem | null> {
    const row = await queryOne<QueueRow>('SELECT * FROM upload_queue WHERE receipt_id = ?', [
      receiptId,
    ]);
    return row ? toItem(row) : null;
  },

  /** Oldest pending job whose backoff has elapsed. 'failed' jobs wait for a manual retry. */
  async getNextRunnable(nowIso: string): Promise<UploadQueueItem | null> {
    const row = await queryOne<QueueRow>(
      `SELECT * FROM upload_queue
        WHERE status = 'pending' AND (next_attempt_at IS NULL OR next_attempt_at <= ?)
        ORDER BY created_at LIMIT 1`,
      [nowIso],
    );
    return row ? toItem(row) : null;
  },

  /** When the next backed-off job becomes runnable (ISO), or null. */
  async earliestNextAttempt(nowIso: string): Promise<string | null> {
    const row = await queryOne<{ t: string | null }>(
      `SELECT MIN(next_attempt_at) AS t FROM upload_queue
        WHERE status = 'pending' AND next_attempt_at > ?`,
      [nowIso],
    );
    return row?.t ?? null;
  },

  async getSummary(): Promise<UploadSummary> {
    const counts = await queryOne<{ pending: number; uploading: number; failed: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending,
         COALESCE(SUM(CASE WHEN status = 'uploading' THEN 1 ELSE 0 END), 0) AS uploading,
         COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed
         FROM upload_queue`,
    );
    const last = await queryOne<{ last_error: string | null }>(
      `SELECT last_error FROM upload_queue
        WHERE status = 'failed' ORDER BY updated_at DESC LIMIT 1`,
    );
    return {
      pending: Number(counts?.pending ?? 0),
      uploading: Number(counts?.uploading ?? 0),
      failed: Number(counts?.failed ?? 0),
      lastFailureCode: last?.last_error ?? null,
    };
  },

  async markUploading(id: string): Promise<void> {
    await run("UPDATE upload_queue SET status = 'uploading', updated_at = ? WHERE id = ?", [
      nowISO(),
      id,
    ]);
  },

  async markCompleted(id: string): Promise<void> {
    await run(
      `UPDATE upload_queue
          SET status = 'completed', last_error = NULL, next_attempt_at = NULL,
              session_uri = NULL, session_created_at = NULL, updated_at = ?
        WHERE id = ?`,
      [nowISO(), id],
    );
  },

  /** Transient failure: try again after a delay, counting the attempt. */
  async scheduleRetry(id: string, nextAttemptIso: string, errorCode: string): Promise<void> {
    await run(
      `UPDATE upload_queue
          SET status = 'pending', retry_count = retry_count + 1, last_error = ?,
              next_attempt_at = ?, updated_at = ?
        WHERE id = ?`,
      [errorCode, nextAttemptIso, nowISO(), id],
    );
  },

  /** Back to the queue WITHOUT counting an attempt (offline, or waiting for reconnect). */
  async revertToPending(id: string, errorCode: string | null): Promise<void> {
    await run(
      `UPDATE upload_queue
          SET status = 'pending', last_error = ?, next_attempt_at = NULL, updated_at = ?
        WHERE id = ?`,
      [errorCode, nowISO(), id],
    );
  },

  /** Needs the user (manual retry). */
  async markFailed(id: string, errorCode: string): Promise<void> {
    await run(
      `UPDATE upload_queue
          SET status = 'failed', last_error = ?, next_attempt_at = NULL, updated_at = ?
        WHERE id = ?`,
      [errorCode, nowISO(), id],
    );
  },

  async saveReservedFileId(id: string, fileId: string): Promise<void> {
    await run('UPDATE upload_queue SET reserved_file_id = ?, updated_at = ? WHERE id = ?', [
      fileId,
      nowISO(),
      id,
    ]);
  },

  async clearReservedFileId(id: string): Promise<void> {
    await run('UPDATE upload_queue SET reserved_file_id = NULL, updated_at = ? WHERE id = ?', [
      nowISO(),
      id,
    ]);
  },

  async saveSession(id: string, sessionUri: string): Promise<void> {
    const now = nowISO();
    await run(
      'UPDATE upload_queue SET session_uri = ?, session_created_at = ?, updated_at = ? WHERE id = ?',
      [sessionUri, now, now, id],
    );
  },

  async clearSession(id: string): Promise<void> {
    await run(
      'UPDATE upload_queue SET session_uri = NULL, session_created_at = NULL, updated_at = ? WHERE id = ?',
      [nowISO(), id],
    );
  },

  /** App was killed mid-upload: put those jobs back in the queue (sessions are kept). */
  async resetStuckUploading(): Promise<void> {
    await run(
      "UPDATE upload_queue SET status = 'pending', updated_at = ? WHERE status = 'uploading'",
      [nowISO()],
    );
  },

  /** Manual retry of one job. */
  async resetForRetry(id: string): Promise<void> {
    await run(
      `UPDATE upload_queue
          SET status = 'pending', retry_count = 0, last_error = NULL, next_attempt_at = NULL,
              updated_at = ?
        WHERE id = ?`,
      [nowISO(), id],
    );
  },

  /** Manual retry of everything that failed. Returns the affected receipt ids. */
  async resetAllFailed(): Promise<string[]> {
    const rows = await query<{ receipt_id: string }>(
      "SELECT receipt_id FROM upload_queue WHERE status = 'failed'",
    );
    await run(
      `UPDATE upload_queue
          SET status = 'pending', retry_count = 0, last_error = NULL, next_attempt_at = NULL,
              updated_at = ?
        WHERE status = 'failed'`,
      [nowISO()],
    );
    return rows.map(r => r.receipt_id);
  },

  /** "Sync now": make backed-off jobs runnable immediately. */
  async clearBackoff(): Promise<void> {
    await run("UPDATE upload_queue SET next_attempt_at = NULL WHERE status = 'pending'");
  },

  async remove(id: string): Promise<void> {
    await run('DELETE FROM upload_queue WHERE id = ?', [id]);
  },
};
