/**
 * Phase 2 connectivity test ONLY. Uploads one small PNG to resitDrive/<year>/Other/ using a
 * multipart request (fine for tiny files). The real receipt pipeline (resumable uploads,
 * queue, retries) arrives in Phase 4.
 *
 * NOTE: the base64 part uses `Content-Transfer-Encoding: base64`. If Drive rejects it on
 * your setup, tell me; the fix is isolated to this file.
 */
import { getCurrentTaxYear } from '../../../utils/date';
import { driveApi, driveUploadApi } from '../auth/driveClient';
import { ensureReceiptFolder, escapeDriveQuery } from '../folders/DriveFolderService';
import { SAMPLE_PNG_BASE64 } from './sampleImage';

export const SAMPLE_FILE_NAME = 'resitDrive-connection-test.png';

export interface SampleUploadResult {
  path: string;
  fileId: string;
  fileName: string;
  webViewLink: string | null;
  existed: boolean;
}

interface DriveFileInfo {
  id: string;
  name: string;
  webViewLink?: string;
}

export async function uploadSampleImage(): Promise<SampleUploadResult> {
  const { folderId, path } = await ensureReceiptFolder(getCurrentTaxYear(), 'other', {
    verify: true,
  });

  // Prevent duplicates: reuse the test file if it is already there.
  const q = `name='${escapeDriveQuery(SAMPLE_FILE_NAME)}' and '${escapeDriveQuery(folderId)}' in parents and trashed=false`;
  const found = await driveApi.get<{ files: DriveFileInfo[] }>('/files', {
    params: { q, fields: 'files(id,name,webViewLink)', spaces: 'drive', pageSize: 1 },
  });
  if (found.data.files.length > 0) {
    const f = found.data.files[0];
    return {
      path,
      fileId: f.id,
      fileName: f.name,
      webViewLink: f.webViewLink ?? null,
      existed: true,
    };
  }

  const boundary = `resitdrive_${Date.now().toString(36)}`;
  const metadata = JSON.stringify({ name: SAMPLE_FILE_NAME, parents: [folderId] });
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: image/png\r\n' +
    'Content-Transfer-Encoding: base64\r\n\r\n' +
    `${SAMPLE_PNG_BASE64}\r\n` +
    `--${boundary}--`;

  const res = await driveUploadApi.post<DriveFileInfo>('/files', body, {
    params: { uploadType: 'multipart', fields: 'id,name,webViewLink' },
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    transformRequest: [(data: unknown) => data], // send the string exactly as built
  });

  return {
    path,
    fileId: res.data.id,
    fileName: res.data.name,
    webViewLink: res.data.webViewLink ?? null,
    existed: false,
  };
}
