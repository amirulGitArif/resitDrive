/**
 * App-private file locations for receipt images.
 *
 *   <Documents>/receipts/staging/   photos being edited (not yet saved as receipts)
 *   <Documents>/receipts/<id>.jpg   final receipt images (kept until upload is confirmed)
 *
 * The database stores the RELATIVE path ("receipts/<id>.jpg"). iOS changes the app
 * container path across updates/reinstalls, so absolute paths must never be persisted.
 */
import * as RNFS from '@dr.pogodin/react-native-fs';

// The trailing slash of DocumentDirectoryPath differs between platforms, so normalise it.
const BASE = RNFS.DocumentDirectoryPath.replace(/\/+$/, '');
const RECEIPTS_DIR = `${BASE}/receipts`;
const STAGING_DIR = `${RECEIPTS_DIR}/staging`;

export async function ensureDirs(): Promise<void> {
  await RNFS.mkdir(STAGING_DIR); // mkdir -p semantics
}

export function stagingPath(id: string, revision: number): string {
  return `${STAGING_DIR}/${id}-r${revision}.jpg`;
}

export function finalRelativePath(receiptId: string): string {
  return `receipts/${receiptId}.jpg`;
}

/** Relative DB path -> absolute filesystem path. Sample/dev placeholders pass through. */
export function resolveReceiptPath(relativePath: string): string {
  if (relativePath.startsWith('sample://') || relativePath.startsWith('/')) {
    return relativePath;
  }
  return `${BASE}/${relativePath}`;
}

export function isSamplePath(relativePath: string): boolean {
  return relativePath.startsWith('sample://');
}

export async function deleteFileQuiet(path: string): Promise<void> {
  try {
    if (await RNFS.exists(path)) {
      await RNFS.unlink(path);
    }
  } catch {
    // best effort; never throw from cleanup
  }
}

/** Removes every staged (unsaved) photo. Call only when no capture session is active. */
export async function clearStaging(): Promise<void> {
  try {
    if (!(await RNFS.exists(STAGING_DIR))) {
      return;
    }
    const entries = await RNFS.readDir(STAGING_DIR);
    await Promise.all(entries.map(e => deleteFileQuiet(e.path)));
  } catch {
    // best effort
  }
}

export async function fileSize(path: string): Promise<number> {
  const stat = await RNFS.stat(path);
  return Number(stat.size);
}

export async function moveFile(from: string, to: string): Promise<void> {
  await deleteFileQuiet(to);
  await RNFS.moveFile(from, to);
}
