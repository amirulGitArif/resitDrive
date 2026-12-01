/**
 * Uploads ONE receipt image to Google Drive. Safe to call repeatedly for the same receipt.
 *
 * Duplicate prevention (a tax document must never be uploaded twice):
 *  1. A Drive file ID is reserved (files.generateIds) and stored BEFORE the first attempt.
 *     Every create uses that same ID, so if a previous attempt actually succeeded but the
 *     response was lost, Drive answers 409 Conflict instead of creating a second file, and
 *     we adopt the existing one.
 *  2. The resumable session URI is stored. After an interruption we ask Drive how many
 *     bytes it has (or whether the file is already complete) and continue from there.
 *  3. After every upload we fetch the Drive file and compare size + MD5 with the local
 *     image before calling it "completed".
 *
 * Nothing here ever deletes anything in Drive.
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import { ReceiptRepository, UploadQueueRepository } from '../../../database/repositories';
import type { Receipt, UploadQueueItem } from '../../../types';
import { fileSize, resolveReceiptPath } from '../../receipts/capture/receiptFiles';
import { driveApi, driveUploadApi } from '../auth/driveClient';
import { ensureReceiptFolder } from '../folders/DriveFolderService';
import { driveFolderNameForCategory } from '../folders/folderNames';
import { DriveError } from '../types';
import { pickUniqueFileName } from './driveFileName';
import { UploadError } from './uploadErrors';
import { reasonFromBody, xhrRequest, XhrResult } from './xhrRequest';

const SESSION_MAX_AGE_MS = 6 * 24 * 60 * 60 * 1000; // Drive sessions last 1 week; renew earlier
const STATUS_TIMEOUT_MS = 30_000;
const PUT_TIMEOUT_MS = 180_000;
const MIME = 'image/jpeg';

export interface UploadedFile {
  driveFileId: string;
  driveFileName: string;
  driveFolderId: string | null;
  driveWebViewLink: string | null;
}

export interface UploadContext {
  receipt: Receipt;
  queueItem: UploadQueueItem;
  /** 0..1 */
  onProgress: (fraction: number) => void;
}

interface RemoteFile {
  id: string;
  name?: string;
  size?: string;
  md5Checksum?: string;
  webViewLink?: string;
  parents?: string[];
  trashed?: boolean;
}

interface LocalInfo {
  fileId: string;
  name: string;
  size: number;
  md5: string;
  getBlob: () => Promise<Blob>;
}

// ---------------------------------------------------------------- preparation

async function ensureReservedFileId(item: UploadQueueItem): Promise<string> {
  if (item.reservedFileId) {
    return item.reservedFileId;
  }
  const res = await driveApi.get<{ ids?: string[] }>('/files/generateIds', {
    params: { count: 1, space: 'drive' },
  });
  const id = res.data.ids?.[0];
  if (!id) {
    throw new UploadError('unexpected', 'Drive did not return a file id');
  }
  await UploadQueueRepository.saveReservedFileId(item.id, id);
  return id;
}

async function ensureFileName(receipt: Receipt): Promise<string> {
  if (receipt.driveFileName) {
    return receipt.driveFileName; // stable across retries
  }
  const name = await pickUniqueFileName(
    {
      receiptDate: receipt.receiptDate,
      categoryLabel: driveFolderNameForCategory(
        receipt.categoryId,
        receipt.categoryName ?? receipt.categoryId,
      ),
      merchantName: receipt.merchantName,
      amount: receipt.amount,
    },
    n => ReceiptRepository.isDriveFileNameTaken(n, receipt.id),
  );
  await ReceiptRepository.setDriveFileName(receipt.id, name);
  return name;
}

async function readBlob(path: string): Promise<Blob> {
  const res = await fetch(`file://${path}`);
  return res.blob();
}

function freshSessionUri(item: UploadQueueItem): string | null {
  if (!item.sessionUri || !item.sessionCreatedAt) {
    return null;
  }
  const age = Date.now() - new Date(item.sessionCreatedAt).getTime();
  return age < SESSION_MAX_AGE_MS ? item.sessionUri : null;
}

// ------------------------------------------------------------ Drive API calls

async function initiateSession(
  local: LocalInfo,
  receiptId: string,
  folderId: string,
): Promise<string> {
  const res = await driveUploadApi.post(
    '/files',
    {
      id: local.fileId,
      name: local.name,
      parents: [folderId],
      mimeType: MIME,
      appProperties: { receiptId, source: 'resitDrive' },
    },
    {
      params: { uploadType: 'resumable' },
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': MIME,
        'X-Upload-Content-Length': String(local.size),
      },
    },
  );
  const location = String(res.headers?.location ?? '');
  if (!location) {
    throw new DriveError('unknown', 'Drive did not return an upload session');
  }
  return location;
}

type SessionStatus =
  | { kind: 'complete' }
  | { kind: 'incomplete'; received: number }
  | { kind: 'expired' };

/** Asks Drive what it has for this session (empty PUT with Content-Range: bytes * / total). */
async function querySession(sessionUri: string, size: number): Promise<SessionStatus> {
  const res = await xhrRequest({
    method: 'PUT',
    url: sessionUri,
    headers: { 'Content-Range': `bytes */${size}` },
    timeoutMs: STATUS_TIMEOUT_MS,
  });
  if (res.status === 200 || res.status === 201) {
    return { kind: 'complete' };
  }
  if (res.status === 308) {
    const match = /bytes=0-(\d+)/.exec(res.getHeader('Range') ?? '');
    return { kind: 'incomplete', received: match ? Number(match[1]) + 1 : 0 };
  }
  if (res.status >= 500) {
    throw new DriveError('server', 'Drive error while checking upload', res.status);
  }
  return { kind: 'expired' }; // 404/410 or any other 4xx: start a new session
}

async function putContent(
  sessionUri: string,
  blob: Blob,
  size: number,
  offset: number,
  onProgress: (fraction: number) => void,
): Promise<XhrResult> {
  const headers: Record<string, string> = { 'Content-Type': MIME };
  if (offset > 0) {
    headers['Content-Range'] = `bytes ${offset}-${size - 1}/${size}`;
  }
  return xhrRequest({
    method: 'PUT',
    url: sessionUri,
    headers,
    body: offset > 0 ? blob.slice(offset) : blob,
    timeoutMs: PUT_TIMEOUT_MS,
    onUploadProgress: (loaded: number) => onProgress(Math.min(1, (offset + loaded) / size)),
  });
}

/** 'done' | 'conflict'; throws for everything else (see Drive "Handle media upload errors"). */
function interpretPut(res: XhrResult): 'done' | 'conflict' {
  const s = res.status;
  if (s === 200 || s === 201) {
    return 'done';
  }
  if (s === 409) {
    return 'conflict';
  }
  const reason = reasonFromBody(res.body);
  if (s === 308 || s >= 500) {
    throw new DriveError('server', 'Upload interrupted', s); // keep session, resume next time
  }
  if (s === 429 || (s === 403 && (reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded'))) {
    throw new DriveError('rate_limit', 'Rate limited', s, reason);
  }
  if (s === 403 && reason === 'storageQuotaExceeded') {
    throw new DriveError('quota', 'Storage quota exceeded', s, reason);
  }
  // Any other 4xx during a resumable upload: the session is unusable, start a new one.
  throw new UploadError('session_invalid', 'Upload session rejected');
}

async function fetchRemote(fileId: string): Promise<RemoteFile | null> {
  try {
    const res = await driveApi.get<RemoteFile>(`/files/${encodeURIComponent(fileId)}`, {
      params: { fields: 'id,name,size,md5Checksum,webViewLink,parents,trashed' },
    });
    return res.data;
  } catch (e) {
    if (e instanceof DriveError && e.kind === 'not_found') {
      return null;
    }
    throw e;
  }
}

/** Confirms the Drive copy matches the local image. Used after upload AND when adopting. */
async function verifyRemote(
  local: LocalInfo,
  queueItemId: string,
  opts: { adopting: boolean },
): Promise<UploadedFile> {
  const remote = await fetchRemote(local.fileId);
  if (!remote) {
    // Adopting a "conflict" whose file we cannot see: genuinely inconsistent.
    // After a normal upload it can be a short indexing delay: retry later.
    throw opts.adopting
      ? new DriveError('conflict', 'Conflicting file not accessible')
      : new DriveError('server', 'Uploaded file not visible yet');
  }
  if (remote.trashed) {
    throw new DriveError('conflict', 'The file is in the Drive trash');
  }
  const sizeOk = remote.size == null || Number(remote.size) === local.size;
  const md5Ok = !remote.md5Checksum || remote.md5Checksum.toLowerCase() === local.md5.toLowerCase();
  if (!sizeOk || !md5Ok) {
    // Never delete anything in Drive. Next manual retry creates a fresh file with a new id.
    await UploadQueueRepository.clearReservedFileId(queueItemId);
    await UploadQueueRepository.clearSession(queueItemId);
    throw new UploadError('integrity', 'Drive copy does not match the local image');
  }
  return {
    driveFileId: remote.id,
    driveFileName: remote.name ?? local.name,
    driveFolderId: remote.parents?.[0] ?? null,
    driveWebViewLink: remote.webViewLink ?? null,
  };
}

// ------------------------------------------------------------- one attempt

async function initiateWithFolderRecovery(
  ctx: UploadContext,
  local: LocalInfo,
  folderId: string,
): Promise<string> {
  try {
    return await initiateSession(local, ctx.receipt.id, folderId);
  } catch (e) {
    if (e instanceof DriveError && e.kind === 'not_found') {
      // The cached folder was deleted/trashed in Drive: rebuild the folder chain once.
      const rebuilt = await ensureReceiptFolder(ctx.receipt.taxYear, ctx.receipt.categoryId, {
        verify: true,
      });
      return initiateSession(local, ctx.receipt.id, rebuilt.folderId);
    }
    throw e;
  }
}

async function attemptUpload(ctx: UploadContext, local: LocalInfo): Promise<UploadedFile> {
  const { queueItem, receipt, onProgress } = ctx;
  const { folderId } = await ensureReceiptFolder(receipt.taxYear, receipt.categoryId);

  let sessionUri = freshSessionUri(queueItem);
  let offset = 0;

  if (sessionUri) {
    const status = await querySession(sessionUri, local.size); // network errors bubble up
    if (status.kind === 'complete') {
      onProgress(1);
      return verifyRemote(local, queueItem.id, { adopting: false });
    }
    if (status.kind === 'incomplete') {
      offset = status.received;
    } else {
      await UploadQueueRepository.clearSession(queueItem.id);
      sessionUri = null;
    }
  }

  if (!sessionUri) {
    try {
      sessionUri = await initiateWithFolderRecovery(ctx, local, folderId);
    } catch (e) {
      if (e instanceof DriveError && e.kind === 'conflict') {
        onProgress(1);
        return verifyRemote(local, queueItem.id, { adopting: true });
      }
      throw e;
    }
    await UploadQueueRepository.saveSession(queueItem.id, sessionUri);
    offset = 0;
  }

  const blob = await local.getBlob();
  const res = await putContent(sessionUri, blob, local.size, offset, onProgress);
  const outcome = interpretPut(res);
  onProgress(1);
  return verifyRemote(local, queueItem.id, { adopting: outcome === 'conflict' });
}

// ---------------------------------------------------------------- public API

export async function uploadReceiptToDrive(ctx: UploadContext): Promise<UploadedFile> {
  const path = resolveReceiptPath(ctx.receipt.localImagePath);
  if (path.startsWith('sample://') || !(await RNFS.exists(path))) {
    throw new UploadError('file_missing', 'Receipt image not found on this phone');
  }
  const size = await fileSize(path);
  if (size <= 0) {
    throw new UploadError('file_missing', 'Receipt image is empty');
  }

  const md5 = await RNFS.hash(path, 'md5');
  const fileId = await ensureReservedFileId(ctx.queueItem);
  const name = await ensureFileName(ctx.receipt);

  let blobPromise: Promise<Blob> | null = null;
  const local: LocalInfo = {
    fileId,
    name,
    size,
    md5,
    getBlob: () => {
      if (!blobPromise) {
        blobPromise = readBlob(path).then(b => {
          if (b.size !== size) {
            throw new UploadError('unexpected', 'Could not read the receipt image');
          }
          return b;
        });
      }
      return blobPromise;
    },
  };

  let restarted = false;
  for (;;) {
    // Re-read the job so a cleared/saved session is always seen.
    const item = (await UploadQueueRepository.getById(ctx.queueItem.id)) ?? ctx.queueItem;
    try {
      return await attemptUpload({ ...ctx, queueItem: item }, local);
    } catch (e) {
      if (e instanceof UploadError && e.code === 'session_invalid') {
        if (restarted) {
          throw new DriveError('bad_request', 'Drive rejected the upload');
        }
        restarted = true;
        await UploadQueueRepository.clearSession(item.id);
        continue;
      }
      throw e;
    }
  }
}
