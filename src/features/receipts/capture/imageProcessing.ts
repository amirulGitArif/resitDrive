/**
 * Image operations on top of react-native-nitro-image (in-memory, no extra native deps).
 * Verified API: loadImage({filePath}), image.width/height, resizeAsync(w,h),
 * rotateAsync(degrees), cropAsync(...), saveToFileAsync(path, 'jpg', quality).
 * Note: file APIs take filesystem paths, NOT file:// URLs.
 */
import { loadImage } from 'react-native-nitro-image';
import type { Image } from 'react-native-nitro-image';

/** Staged copy (editing): high quality so repeated edits don't visibly degrade. */
export const STAGE_MAX_SIDE = 2600;
export const STAGE_QUALITY = 92;
/** Final saved copy: readable for tax documents, ~300-600 KB for a typical receipt. */
export const FINAL_MAX_SIDE = 2200;
export const FINAL_QUALITY = 82;

/**
 * If "Rotate right" turns the picture the wrong way on your device, swap these two values.
 * (Direction of a positive angle is not stated in the library docs.)
 */
export const ROTATE_RIGHT_DEGREES = 90;
export const ROTATE_LEFT_DEGREES = 270;

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function stripFileScheme(uri: string): string {
  return uri.startsWith('file://') ? decodeURIComponent(uri.slice('file://'.length)) : uri;
}

export function loadFromPath(path: string): Promise<Image> {
  return loadImage({ filePath: stripFileScheme(path) });
}

/** Scales down (never up) so the longest side is at most maxSide. */
export async function fitWithin(image: Image, maxSide: number): Promise<Image> {
  const longest = Math.max(image.width, image.height);
  if (longest <= maxSide) {
    return image;
  }
  const scale = maxSide / longest;
  return image.resizeAsync(Math.round(image.width * scale), Math.round(image.height * scale));
}

export function rotateImage(image: Image, degrees: number): Promise<Image> {
  return image.rotateAsync(degrees);
}

/**
 * The library docs show cropAsync(100, 100, 50, 50) without naming the arguments, so this
 * tries (x, y, width, height) first and verifies the RESULT SIZE; if that is not what we
 * asked for it falls back to (startX, startY, endX, endY). The working mode is remembered.
 * Once you confirm which one your version uses, tell me and I will pin it.
 */
type CropMode = 'xywh' | 'ltrb';
let cropMode: CropMode | null = null;

export async function cropImage(image: Image, rect: CropRect): Promise<Image> {
  const x = Math.max(0, Math.round(rect.x));
  const y = Math.max(0, Math.round(rect.y));
  const w = Math.max(1, Math.min(Math.round(rect.width), image.width - x));
  const h = Math.max(1, Math.min(Math.round(rect.height), image.height - y));

  const attempt = async (mode: CropMode): Promise<Image | null> => {
    try {
      const out =
        mode === 'xywh' ? await image.cropAsync(x, y, w, h) : await image.cropAsync(x, y, x + w, y + h);
      const ok = Math.abs(out.width - w) <= 2 && Math.abs(out.height - h) <= 2;
      return ok ? out : null;
    } catch {
      return null;
    }
  };

  const order: CropMode[] = cropMode ? [cropMode] : ['xywh', 'ltrb'];
  for (const mode of order) {
    const out = await attempt(mode);
    if (out) {
      cropMode = mode;
      if (__DEV__) {
        console.log('[crop] argument mode:', mode);
      }
      return out;
    }
  }
  throw new Error('Could not crop this image');
}

export async function saveJpeg(image: Image, absolutePath: string, quality: number): Promise<void> {
  await image.saveToFileAsync(absolutePath, 'jpg', quality);
}
