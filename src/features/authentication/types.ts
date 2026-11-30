export interface AccountInfo {
  id: string;
  email: string;
  name: string | null;
}

export type AuthStatus = 'unknown' | 'signedOut' | 'signedIn' | 'reauthRequired';
