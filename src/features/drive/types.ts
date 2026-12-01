export type DriveErrorKind =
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

/** Safe error: carries only a kind, HTTP status and Google's reason code. No tokens or headers. */
export class DriveError extends Error {
  readonly kind: DriveErrorKind;
  readonly status?: number;
  readonly reason?: string;

  constructor(kind: DriveErrorKind, message: string, status?: number, reason?: string) {
    super(message);
    this.name = 'DriveError';
    this.kind = kind;
    this.status = status;
    this.reason = reason;
  }
}

export function driveErrorMessage(e: unknown): string {
  if (e instanceof DriveError) {
    switch (e.kind) {
      case 'network':
        return 'No connection to Google Drive. Check your internet and try again.';
      case 'auth':
        return 'Google authorization expired. Reconnect your Google account.';
      case 'permission':
        return 'Drive permission was not granted. Reconnect and allow access to files created by resitDrive.';
      case 'quota':
        return 'Your Google Drive storage is full.';
      case 'rate_limit':
        return 'Google Drive is busy. Try again in a moment.';
      case 'conflict':
        return 'A file with this identity already exists in Google Drive.';
      case 'not_found':
        return 'A Drive folder or file could not be found.';
      case 'server':
        return 'Google Drive had a temporary problem. Try again later.';
      default:
        return 'Something went wrong talking to Google Drive.';
    }
  }
  return e instanceof Error ? e.message : 'Something went wrong.';
}
