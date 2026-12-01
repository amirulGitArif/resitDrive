/**
 * Minimal Promise wrapper over XMLHttpRequest for the resumable-session PUT calls.
 * Used (instead of axios) because it gives exact control over: Blob bodies, upload
 * progress, the 308 "Resume Incomplete" status and the Range response header.
 *
 * The session URI is the credential for these calls. It is never logged.
 */
import { DriveError } from '../types';

export interface XhrResult {
  status: number;
  body: string;
  getHeader: (name: string) => string | null;
}

export interface XhrOptions {
  method: 'PUT' | 'POST' | 'GET';
  url: string;
  headers?: Record<string, string>;
  body?: string | Blob | null;
  timeoutMs: number;
  onUploadProgress?: (loaded: number, total: number) => void;
}

export function xhrRequest(opts: XhrOptions): Promise<XhrResult> {
  return new Promise<XhrResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(opts.method, opts.url);
    for (const [name, value] of Object.entries(opts.headers ?? {})) {
      xhr.setRequestHeader(name, value);
    }
    xhr.timeout = opts.timeoutMs;

    if (opts.onUploadProgress && xhr.upload) {
      xhr.upload.onprogress = (e: ProgressEvent) => {
        if (e.lengthComputable) {
          opts.onUploadProgress?.(e.loaded, e.total);
        }
      };
    }

    xhr.onload = () =>
      resolve({
        status: xhr.status,
        body: typeof xhr.responseText === 'string' ? xhr.responseText : '',
        getHeader: (name: string) => xhr.getResponseHeader(name),
      });
    xhr.onerror = () => reject(new DriveError('network', 'Network error'));
    xhr.ontimeout = () => reject(new DriveError('network', 'Request timed out'));
    xhr.onabort = () => reject(new DriveError('network', 'Request aborted'));

    xhr.send(opts.body ?? null);
  });
}

/** Google error `reason` from a JSON error body, if present. */
export function reasonFromBody(body: string): string | undefined {
  try {
    const parsed = JSON.parse(body) as { error?: { errors?: { reason?: string }[]; status?: string } };
    return parsed?.error?.errors?.[0]?.reason ?? parsed?.error?.status;
  } catch {
    return undefined;
  }
}
