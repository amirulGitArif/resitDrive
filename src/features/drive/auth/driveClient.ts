/**
 * Authenticated Axios clients for Google Drive API v3.
 *  - Adds a fresh Bearer token to every request (never logged, never stored).
 *  - On 401: drops the cached token and retries ONCE; if still rejected, signals that the
 *    user must reconnect.
 *  - Converts every failure to a safe DriveError (no headers/tokens in messages).
 *  - Does NOT auto-retry non-idempotent calls. Retries/backoff live in the upload queue (Phase 4).
 */
import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import * as GoogleAuth from '../../authentication/services/googleAuth';
import { DriveError } from '../types';

type RetriableConfig = InternalAxiosRequestConfig & { _authRetried?: boolean };

let onAuthFailure: (() => void) | null = null;

/** Registered by the auth store so this module needn't import it (avoids a cycle). */
export function setAuthFailureHandler(handler: (() => void) | null): void {
  onAuthFailure = handler;
}

export function toDriveError(e: AxiosError): DriveError {
  const status = e.response?.status;
  if (!e.response) {
    return new DriveError('network', 'Network error');
  }
  const data = e.response.data as { error?: { errors?: { reason?: string }[]; status?: string } };
  const reason = data?.error?.errors?.[0]?.reason ?? data?.error?.status;

  if (status === 401) {
    return new DriveError('auth', 'Unauthorized', status, reason);
  }
  if (status === 404) {
    return new DriveError('not_found', 'Not found', status, reason);
  }
  if (status === 409) {
    return new DriveError('conflict', 'Conflict', status, reason);
  }
  if (status === 429) {
    return new DriveError('rate_limit', 'Rate limited', status, reason);
  }
  if (status === 403) {
    if (reason === 'storageQuotaExceeded') {
      return new DriveError('quota', 'Storage quota exceeded', status, reason);
    }
    if (reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded') {
      return new DriveError('rate_limit', 'Rate limited', status, reason);
    }
    return new DriveError('permission', 'Permission denied', status, reason);
  }
  if (status && status >= 500) {
    return new DriveError('server', 'Server error', status, reason);
  }
  if (status && status >= 400) {
    return new DriveError('bad_request', 'Bad request', status, reason);
  }
  return new DriveError('unknown', 'Unknown error', status, reason);
}

function attachAuth(client: AxiosInstance): AxiosInstance {
  client.interceptors.request.use(async config => {
    let token: string;
    try {
      token = await GoogleAuth.getAccessToken();
    } catch {
      onAuthFailure?.();
      throw new DriveError('auth', 'Google authorization is required');
    }
    config.headers.set('Authorization', `Bearer ${token}`);
    return config;
  });

  client.interceptors.response.use(
    response => response,
    async (error: unknown) => {
      if (error instanceof DriveError) {
        throw error; // thrown by the request interceptor above
      }
      if (!axios.isAxiosError(error)) {
        throw new DriveError('unknown', 'Unexpected error');
      }

      const config = error.config as RetriableConfig | undefined;
      if (error.response?.status === 401 && config && !config._authRetried) {
        config._authRetried = true;
        const used = String(config.headers.get('Authorization') ?? '').replace('Bearer ', '');
        if (used) {
          try {
            await GoogleAuth.invalidateToken(used);
          } catch {
            // ignore; the retry will request a token anyway
          }
        }
        return client.request(config);
      }

      const driveError = toDriveError(error);
      if (driveError.kind === 'auth') {
        onAuthFailure?.();
      }
      throw driveError;
    },
  );
  return client;
}

/** Metadata calls: https://www.googleapis.com/drive/v3 */
export const driveApi = attachAuth(
  axios.create({ baseURL: 'https://www.googleapis.com/drive/v3', timeout: 30000 }),
);

/** Media upload calls: https://www.googleapis.com/upload/drive/v3 */
export const driveUploadApi = attachAuth(
  axios.create({ baseURL: 'https://www.googleapis.com/upload/drive/v3', timeout: 60000 }),
);
