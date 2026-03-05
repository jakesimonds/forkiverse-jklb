// Auth utilities for Forkiverse (Mastodon)
// Phase 0: Empty shell. Real auth added in Phase 4.

export interface MastodonSession {
  instanceUrl: string;
  accessToken: string;
  accountId: string;
}

export async function initializeAuth(): Promise<null> {
  return null;
}

export function loadSessionFromStorage(): null {
  return null;
}

export async function signOutAndClearStorage(): Promise<void> {
  // no-op
}
