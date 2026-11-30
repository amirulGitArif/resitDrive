/**
 * Find-or-create Drive folders: resitDrive/<year>/<category>.
 *
 * Duplicate prevention:
 *  1. Local SQLite cache of Drive folder IDs (checked first, no network).
 *  2. Else search Drive for an existing app-created folder (drive.file only sees files this
 *     app created, so this also recovers after a reinstall or cache clear).
 *  3. Else create it.
 *  4. Concurrent calls for the same folder share one in-flight promise.
 */
import { DRIVE_ROOT_FOLDER_NAME } from '../../../app/config/constants';
import { CategoryRepository, DriveFolderRepository } from '../../../database/repositories';
import type { DriveFolderType } from '../../../types';
import { driveApi } from '../auth/driveClient';
import { DriveError } from '../types';
import { driveFolderNameForCategory } from './folderNames';

export const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

/** Escape a value for use inside single quotes in a Drive `q` expression. */
export function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function findFolderOnDrive(name: string, parentId: string | null): Promise<string | null> {
  const parentClause = parentId ? `'${escapeDriveQuery(parentId)}' in parents` : "'root' in parents";
  const q = `mimeType='${FOLDER_MIME_TYPE}' and name='${escapeDriveQuery(name)}' and trashed=false and ${parentClause}`;
  const res = await driveApi.get<{ files: { id: string }[] }>('/files', {
    params: { q, fields: 'files(id)', spaces: 'drive', pageSize: 10, orderBy: 'createdTime' },
  });
  // Oldest first, so if duplicates ever exist we consistently pick the same one.
  return res.data.files.length > 0 ? res.data.files[0].id : null;
}

async function createFolderOnDrive(name: string, parentId: string | null): Promise<string> {
  const body: { name: string; mimeType: string; parents?: string[] } = {
    name,
    mimeType: FOLDER_MIME_TYPE,
  };
  if (parentId) {
    body.parents = [parentId];
  }
  const res = await driveApi.post<{ id: string }>('/files', body, { params: { fields: 'id' } });
  return res.data.id;
}

export async function getFolderStatus(driveFolderId: string): Promise<'ok' | 'missing'> {
  try {
    const res = await driveApi.get<{ id: string; trashed?: boolean }>(
      `/files/${encodeURIComponent(driveFolderId)}`,
      { params: { fields: 'id,trashed' } },
    );
    return res.data.trashed ? 'missing' : 'ok';
  } catch (e) {
    if (e instanceof DriveError && e.kind === 'not_found') {
      return 'missing';
    }
    throw e;
  }
}

const inFlight = new Map<string, Promise<string>>();

function ensureFolder(
  type: DriveFolderType,
  name: string,
  parentDriveId: string | null,
): Promise<string> {
  const key = `${type}|${parentDriveId ?? ''}|${name}`;
  const existing = inFlight.get(key);
  if (existing) {
    return existing;
  }
  const promise = (async () => {
    const cached = await DriveFolderRepository.find(type, name, parentDriveId);
    if (cached) {
      return cached.driveFolderId;
    }
    let id = await findFolderOnDrive(name, parentDriveId);
    if (!id) {
      id = await createFolderOnDrive(name, parentDriveId);
    }
    await DriveFolderRepository.insert(type, name, parentDriveId, id);
    return id;
  })().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

interface Segment {
  type: DriveFolderType;
  name: string;
}

/**
 * Resolves a chain of folders, returning their Drive IDs in order.
 * With verify=true, each folder is checked against Drive; if one was deleted or trashed
 * (cache is stale), the cache below it is dropped and the chain is rebuilt once.
 */
async function ensurePath(segments: Segment[], verify: boolean): Promise<string[]> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const ids: string[] = [];
    let parent: string | null = null;
    for (const segment of segments) {
      const id: string = await ensureFolder(segment.type, segment.name, parent);
      ids.push(id);
      parent = id;
    }
    if (!verify) {
      return ids;
    }
    let stale: string | null = null;
    for (const id of ids) {
      if ((await getFolderStatus(id)) === 'missing') {
        stale = id;
        break;
      }
    }
    if (!stale) {
      return ids;
    }
    await DriveFolderRepository.removeSubtree(stale);
  }
  throw new DriveError('unknown', 'Could not prepare Drive folders');
}

export async function ensureRootFolder(opts: { verify?: boolean } = {}): Promise<string> {
  const ids = await ensurePath(
    [{ type: 'root', name: DRIVE_ROOT_FOLDER_NAME }],
    opts.verify ?? false,
  );
  return ids[0];
}

export interface ReceiptFolder {
  folderId: string;
  path: string; // e.g. "resitDrive/2026/Medical"
}

export async function ensureReceiptFolder(
  taxYear: number,
  categoryId: string,
  opts: { verify?: boolean } = {},
): Promise<ReceiptFolder> {
  const category = await CategoryRepository.getById(categoryId);
  if (!category) {
    throw new Error(`Unknown category: ${categoryId}`);
  }
  const categoryFolder = driveFolderNameForCategory(category.id, category.name);
  const ids = await ensurePath(
    [
      { type: 'root', name: DRIVE_ROOT_FOLDER_NAME },
      { type: 'year', name: String(taxYear) },
      { type: 'category', name: categoryFolder },
    ],
    opts.verify ?? false,
  );
  return {
    folderId: ids[2],
    path: `${DRIVE_ROOT_FOLDER_NAME}/${taxYear}/${categoryFolder}`,
  };
}
