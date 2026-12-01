import { DriveError } from '../types';

/** Failures that are about the upload itself rather than the Drive API call. */
export type UploadErrorCode = 'file_missing' | 'integrity' | 'session_invalid' | 'unexpected';

export class UploadError extends Error {
  readonly code: UploadErrorCode;
  constructor(code: UploadErrorCode, message: string) {
    super(message);
    this.name = 'UploadError';
    this.code = code;
  }
}

/** Stored in upload_queue.last_error. A short code only: never URLs, paths or tokens. */
export type FailureCode =
  | UploadErrorCode
  | 'network'
  | 'auth'
  | 'permission'
  | 'not_found'
  | 'conflict'
  | 'rate_limit'
  | 'quota'
  | 'server'
  | 'bad_request'
  | 'unknown';

export function failureCodeOf(e: unknown): FailureCode {
  if (e instanceof UploadError) {
    return e.code;
  }
  if (e instanceof DriveError) {
    return e.kind;
  }
  return 'unknown';
}

export function uploadFailureMessage(code: string | null | undefined): string {
  switch (code) {
    case 'network':
      return 'No connection to Google Drive.';
    case 'server':
      return 'Google Drive had a temporary problem.';
    case 'rate_limit':
      return 'Google Drive is busy.';
    case 'quota':
      return 'Your Google Drive storage is full. Free up space, then retry.';
    case 'auth':
    case 'permission':
      return 'Google Drive needs to be reconnected.';
    case 'file_missing':
      return 'The receipt image is missing from this phone.';
    case 'integrity':
      return 'Upload verification failed (the Drive copy did not match).';
    case 'conflict':
      return 'A conflicting file exists in Drive.';
    case 'bad_request':
    case 'not_found':
    case 'session_invalid':
      return 'Google Drive rejected this upload.';
    default:
      return 'The upload failed unexpectedly.';
  }
}
