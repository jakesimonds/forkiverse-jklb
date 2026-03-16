// Auth utilities for Forkiverse (Mastodon OAuth 2.0)
// Dynamic app registration + PKCE authorization code flow
// No server-side component needed — each browser install gets its own client credentials.

import type { MastodonApplication, MastodonToken, MastodonAccount } from './mastodon-types';

const DEFAULT_INSTANCE = 'https://theforkiverse.com';
const SCOPES = 'read write:favourites write:statuses write:follows';

// Storage keys for OAuth state
const STORAGE_KEY_CLIENT = 'forkiverse_oauth_client';
const STORAGE_KEY_TOKEN = 'forkiverse_oauth_token';
const STORAGE_KEY_PKCE = 'forkiverse_oauth_pkce';
const STORAGE_KEY_STATE = 'forkiverse_oauth_state';
const STORAGE_KEY_INSTANCE = 'forkiverse_oauth_instance';

export interface MastodonSession {
  instanceUrl: string;
  accessToken: string;
  accountId: string;
}

// --- PKCE helpers ---

function generateRandomString(length: number): string {
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function sha256(plain: string): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  return crypto.subtle.digest('SHA-256', encoder.encode(plain));
}

function base64UrlEncode(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function generatePKCE(): Promise<{ verifier: string; challenge: string }> {
  const verifier = generateRandomString(64);
  const hashed = await sha256(verifier);
  const challenge = base64UrlEncode(hashed);
  return { verifier, challenge };
}

// --- App registration ---

function getRedirectUri(): string {
  return `${window.location.origin}/oauth/callback`;
}

interface StoredClient {
  instanceUrl: string;
  clientId: string;
  clientSecret: string;
}

function loadStoredClient(instanceUrl: string): StoredClient | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_CLIENT);
    if (!stored) return null;
    const client = JSON.parse(stored) as StoredClient;
    if (client.instanceUrl === instanceUrl) return client;
    return null;
  } catch {
    return null;
  }
}

function saveClient(client: StoredClient): void {
  localStorage.setItem(STORAGE_KEY_CLIENT, JSON.stringify(client));
}

async function registerApp(instanceUrl: string): Promise<StoredClient> {
  const existing = loadStoredClient(instanceUrl);
  if (existing) return existing;

  const response = await fetch(`${instanceUrl}/api/v1/apps`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_name: 'jklb Forkiverse',
      redirect_uris: getRedirectUri(),
      scopes: SCOPES,
      website: window.location.origin,
    }),
  });

  if (!response.ok) {
    throw new Error(`App registration failed: ${response.status} ${response.statusText}`);
  }

  const app = (await response.json()) as MastodonApplication;
  if (!app.client_id || !app.client_secret) {
    throw new Error('App registration returned incomplete credentials');
  }

  const client: StoredClient = {
    instanceUrl,
    clientId: app.client_id,
    clientSecret: app.client_secret,
  };
  saveClient(client);
  return client;
}

// --- Login flow ---

function parseInstanceFromHandle(handle: string): string {
  // Strip leading @
  const cleaned = handle.startsWith('@') ? handle.slice(1) : handle;
  const parts = cleaned.split('@');
  if (parts.length >= 2 && parts[1]) {
    return `https://${parts[1]}`;
  }
  return DEFAULT_INSTANCE;
}

export async function startLogin(handle: string): Promise<void> {
  const instanceUrl = parseInstanceFromHandle(handle);

  // Register app (or load existing credentials)
  const client = await registerApp(instanceUrl);

  // Generate PKCE
  const pkce = await generatePKCE();
  localStorage.setItem(STORAGE_KEY_PKCE, pkce.verifier);

  // Generate state for CSRF protection
  const state = generateRandomString(32);
  localStorage.setItem(STORAGE_KEY_STATE, state);

  // Store instance URL for callback
  localStorage.setItem(STORAGE_KEY_INSTANCE, instanceUrl);

  // Redirect to Mastodon authorization page
  const params = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: getRedirectUri(),
    response_type: 'code',
    scope: SCOPES,
    state,
    code_challenge: pkce.challenge,
    code_challenge_method: 'S256',
  });

  window.location.href = `${instanceUrl}/oauth/authorize?${params.toString()}`;
}

// --- Token exchange (called after redirect back) ---

export async function handleOAuthCallback(code: string, state: string): Promise<MastodonSession> {
  // Verify state
  const savedState = localStorage.getItem(STORAGE_KEY_STATE);
  if (!savedState || savedState !== state) {
    throw new Error('OAuth state mismatch — possible CSRF attack');
  }

  const instanceUrl = localStorage.getItem(STORAGE_KEY_INSTANCE);
  if (!instanceUrl) {
    throw new Error('No instance URL found — OAuth flow incomplete');
  }

  const client = loadStoredClient(instanceUrl);
  if (!client) {
    throw new Error('No client credentials found — OAuth flow incomplete');
  }

  const verifier = localStorage.getItem(STORAGE_KEY_PKCE);
  if (!verifier) {
    throw new Error('No PKCE verifier found — OAuth flow incomplete');
  }

  // Exchange code for token
  const response = await fetch(`${instanceUrl}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: client.clientId,
      client_secret: client.clientSecret,
      redirect_uri: getRedirectUri(),
      code_verifier: verifier,
    }),
  });

  if (!response.ok) {
    throw new Error(`Token exchange failed: ${response.status} ${response.statusText}`);
  }

  const token = (await response.json()) as MastodonToken;

  // Clean up PKCE and state
  localStorage.removeItem(STORAGE_KEY_PKCE);
  localStorage.removeItem(STORAGE_KEY_STATE);

  // Verify token and get account info
  const account = await verifyToken(instanceUrl, token.access_token);

  const session: MastodonSession = {
    instanceUrl,
    accessToken: token.access_token,
    accountId: account.id,
  };

  // Persist session
  localStorage.setItem(STORAGE_KEY_TOKEN, JSON.stringify(session));

  return session;
}

// --- Token verification ---

export async function verifyToken(instanceUrl: string, accessToken: string): Promise<MastodonAccount> {
  const response = await fetch(`${instanceUrl}/api/v1/accounts/verify_credentials`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Token verification failed: ${response.status}`);
  }

  return (await response.json()) as MastodonAccount;
}

// --- Session management ---

export function loadSessionFromStorage(): MastodonSession | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_TOKEN);
    if (!stored) return null;
    return JSON.parse(stored) as MastodonSession;
  } catch {
    return null;
  }
}

export async function signOutAndClearStorage(): Promise<void> {
  const session = loadSessionFromStorage();
  const client = session ? loadStoredClient(session.instanceUrl) : null;

  // Try to revoke token
  if (session && client) {
    try {
      await fetch(`${session.instanceUrl}/oauth/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: client.clientId,
          client_secret: client.clientSecret,
          token: session.accessToken,
        }),
      });
    } catch {
      // Revocation is best-effort
    }
  }

  // Clear all OAuth storage
  localStorage.removeItem(STORAGE_KEY_TOKEN);
  localStorage.removeItem(STORAGE_KEY_PKCE);
  localStorage.removeItem(STORAGE_KEY_STATE);
  localStorage.removeItem(STORAGE_KEY_INSTANCE);
  // Keep STORAGE_KEY_CLIENT so re-login doesn't need to re-register
}

export async function initializeAuth(): Promise<MastodonSession | null> {
  return loadSessionFromStorage();
}

/**
 * Process OAuth callback before React renders.
 * Called from main.tsx with top-level await so by the time React mounts,
 * the session is already in localStorage. No StrictMode race conditions.
 */
export async function processOAuthCallbackBeforeRender(): Promise<MastodonSession | null> {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');

  if (!code || !state) return null;

  // Clean URL immediately
  window.history.replaceState({}, '', '/');

  try {
    const session = await handleOAuthCallback(code, state);
    return session;
  } catch (err) {
    console.error('OAuth callback failed:', err);
    return null;
  }
}
