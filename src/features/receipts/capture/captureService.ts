/**
 * Capture pipeline: camera/gallery -> staging -> (edit) -> final receipt.
 *
 * Safety rules:
 *  - Nothing is uploaded or recorded until the user taps Save.
 *  - On Save the final image is written FIRST, then the DB row + upload-queue entry are
 *    inserted in ONE transaction. If the DB step fails the final file is removed again.
 *  - The final image is never deleted by this module after a successful save
 *    (it is kept until upload is confirmed).
 */
import type { Image } from 'react-native-nitro-image';
import { withTransaction } from '../../../database/client';
import { ReceiptRepository, UploadQueueRepository } from '../../../database/repositories';
import { kick as kickUploads } from '../../drive/upload/syncManager';
import type { CaptureItem } from '../../../store/captureStore';
import type { Receipt } from '../../../types';
import { uuid } from '../../../utils/uuid';
import {
  FINAL_MAX_SIDE,
  FINAL_QUALITY,
  ROTATE_LEFT_DEGREES,
  ROTATE_RIGHT_DEGREES,
  STAGE_MAX_SIDE,
  STAGE_QUALITY,
  cropImage,
  fitWithin,
  loadFromPath,
  rotateImage,
  saveJpeg,
  CropRect,
} from './imageProcessing';
import {
  deleteFileQuiet,
  ensureDirs,
  fileSize,
  finalRelativePath,
  resolveReceiptPath,
  stagingPath,
} from './receiptFiles';

/** Writes an in-memory image to staging as a new capture item. */
export async function stageImage(image: Image): Promise<CaptureItem> {
  await ensureDirs();
  const id = uuid();
  const path = stagingPath(id, 0);
  const fitted = await fitWithin(image, STAGE_MAX_SIDE);
  await saveJpeg(fitted, path, STAGE_QUALITY);
  return { id, path, width: fitted.width, height: fitted.height, revision: 0 };
}

/** Imports an existing image file (e.g. from the gallery) into staging. */
export async function stageFromFile(path: string): Promise<CaptureItem> {
  const image = await loadFromPath(path);
  return stageImage(image);
}

type Edit = 'rotateRight' | 'rotateLeft' | { crop: CropRect };

/** Applies an edit and writes a NEW staged file (new path => no stale image caching). */
export async function editStagedItem(item: CaptureItem, edit: Edit): Promise<CaptureItem> {
  const source = await loadFromPath(item.path);
  let result: Image;
  if (edit === 'rotateRight') {
    result = await rotateImage(source, ROTATE_RIGHT_DEGREES);
  } else if (edit === 'rotateLeft') {
    result = await rotateImage(source, ROTATE_LEFT_DEGREES);
  } else {
    result = await cropImage(source, edit.crop);
  }
  const revision = item.revision + 1;
  const path = stagingPath(item.id, revision);
  await saveJpeg(result, path, STAGE_QUALITY);
  await deleteFileQuiet(item.path);
  return { ...item, path, revision, width: result.width, height: result.height };
}

export interface ReceiptFormInput {
  merchantName: string | null;
  receiptDate: string; // YYYY-MM-DD
  amount: number | null;
  categoryId: string;
  taxYear: number;
  notes: string | null;
}

/** Saves the staged image + metadata as a receipt queued for upload. */
export async function saveReceipt(item: CaptureItem, input: ReceiptFormInput): Promise<Receipt> {
  const id = uuid();
  const relativePath = finalRelativePath(id);
  const absolutePath = resolveReceiptPath(relativePath);

  // 1. Final image (resized + compressed) written first.
  await ensureDirs();
  const source = await loadFromPath(item.path);
  const fitted = await fitWithin(source, FINAL_MAX_SIDE);
  await saveJpeg(fitted, absolutePath, FINAL_QUALITY);
  if ((await fileSize(absolutePath)) <= 0) {
    await deleteFileQuiet(absolutePath);
    throw new Error('The receipt image could not be saved');
  }

  // 2. Metadata + queue entry atomically.
  try {
    const receipt = await withTransaction(async () => {
      const created = await ReceiptRepository.create({
        id,
        merchantName: input.merchantName,
        receiptDate: input.receiptDate,
        amount: input.amount,
        categoryId: input.categoryId,
        taxYear: input.taxYear,
        notes: input.notes,
        localImagePath: relativePath,
        uploadStatus: 'pending',
      });
      await UploadQueueRepository.enqueue(id);
      return created;
    });
    // 3. The staged working copy is no longer needed (the final copy is kept).
    await deleteFileQuiet(item.path);
    kickUploads(); // start uploading right away if online and connected
    return receipt;
  } catch (e) {
    await deleteFileQuiet(absolutePath);
    throw e;
  }
}
