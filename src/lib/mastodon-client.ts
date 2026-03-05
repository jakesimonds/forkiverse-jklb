// Mastodon REST API client for The Forkiverse
// Phase 1: Read-only public endpoints. Auth endpoints stubbed for Phase 4.

import type {
  MastodonStatus,
  MastodonAccount,
  MastodonContext,
  MastodonNotification,
  MastodonRelationship,
  MastodonApplication,
  MastodonToken,
} from './mastodon-types';

const DEFAULT_INSTANCE = 'https://theforkiverse.com';
const DEFAULT_TIMEOUT = 15_000;

export class MastodonAPIError extends Error {
  statusCode: number;
  statusText: string;

  constructor(statusCode: number, statusText: string, message?: string) {
    super(message ?? `Mastodon API error: ${statusCode} ${statusText}`);
    this.name = 'MastodonAPIError';
    this.statusCode = statusCode;
    this.statusText = statusText;
  }
}

interface RequestOptions {
  token?: string;
  timeout?: number;
}

async function request<T>(
  url: string,
  options: RequestOptions & RequestInit = {},
): Promise<T> {
  const { token, timeout = DEFAULT_TIMEOUT, ...fetchOptions } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(fetchOptions.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (
    fetchOptions.method === 'POST' &&
    !headers['Content-Type'] &&
    fetchOptions.body
  ) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...fetchOptions,
      headers,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new MastodonAPIError(response.status, response.statusText);
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timeoutId);
  }
}

function apiUrl(instanceUrl: string, path: string): string {
  return `${instanceUrl}/api/v1${path}`;
}

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const entries = Object.entries(params).filter(
    (entry): entry is [string, string | number | boolean] => entry[1] !== undefined,
  );
  if (entries.length === 0) return '';
  return '?' + entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}

// ── Public endpoints (no auth needed) ──────────────────────────────

export function fetchPublicTimeline(
  params?: { local?: boolean; limit?: number; max_id?: string },
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus[]> {
  const query = buildQuery({
    local: params?.local,
    limit: params?.limit,
    max_id: params?.max_id,
  });
  return request<MastodonStatus[]>(apiUrl(instanceUrl, `/timelines/public${query}`));
}

export function fetchStatus(
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus> {
  return request<MastodonStatus>(apiUrl(instanceUrl, `/statuses/${id}`));
}

export function fetchStatusContext(
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonContext> {
  return request<MastodonContext>(apiUrl(instanceUrl, `/statuses/${id}/context`));
}

export function fetchAccount(
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonAccount> {
  return request<MastodonAccount>(apiUrl(instanceUrl, `/accounts/${id}`));
}

export function fetchAccountStatuses(
  id: string,
  params?: { limit?: number; max_id?: string; exclude_replies?: boolean; exclude_reblogs?: boolean },
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus[]> {
  const query = buildQuery({
    limit: params?.limit,
    max_id: params?.max_id,
    exclude_replies: params?.exclude_replies,
    exclude_reblogs: params?.exclude_reblogs,
  });
  return request<MastodonStatus[]>(apiUrl(instanceUrl, `/accounts/${id}/statuses${query}`));
}

// ── Authenticated endpoints (Phase 4+) ─────────────────────────────

export function fetchHomeTimeline(
  token: string,
  params?: { limit?: number; max_id?: string },
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus[]> {
  const query = buildQuery({
    limit: params?.limit,
    max_id: params?.max_id,
  });
  return request<MastodonStatus[]>(apiUrl(instanceUrl, `/timelines/home${query}`), { token });
}

export function fetchNotifications(
  token: string,
  params?: { limit?: number; max_id?: string; types?: string[] },
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonNotification[]> {
  const baseQuery = buildQuery({
    limit: params?.limit,
    max_id: params?.max_id,
  });
  const typesQuery = params?.types
    ?.map((t) => `types[]=${encodeURIComponent(t)}`)
    .join('&');
  const separator = baseQuery ? '&' : '?';
  const fullQuery = typesQuery ? `${baseQuery}${separator}${typesQuery}` : baseQuery;
  return request<MastodonNotification[]>(
    apiUrl(instanceUrl, `/notifications${fullQuery}`),
    { token },
  );
}

export function favouriteStatus(
  token: string,
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus> {
  return request<MastodonStatus>(apiUrl(instanceUrl, `/statuses/${id}/favourite`), {
    token,
    method: 'POST',
  });
}

export function unfavouriteStatus(
  token: string,
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus> {
  return request<MastodonStatus>(apiUrl(instanceUrl, `/statuses/${id}/unfavourite`), {
    token,
    method: 'POST',
  });
}

export function reblogStatus(
  token: string,
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus> {
  return request<MastodonStatus>(apiUrl(instanceUrl, `/statuses/${id}/reblog`), {
    token,
    method: 'POST',
  });
}

export function unreblogStatus(
  token: string,
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus> {
  return request<MastodonStatus>(apiUrl(instanceUrl, `/statuses/${id}/unreblog`), {
    token,
    method: 'POST',
  });
}

export function createStatus(
  token: string,
  params: {
    status: string;
    in_reply_to_id?: string;
    quote_id?: string;
    visibility?: 'public' | 'unlisted' | 'private' | 'direct';
    sensitive?: boolean;
    spoiler_text?: string;
  },
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonStatus> {
  return request<MastodonStatus>(apiUrl(instanceUrl, '/statuses'), {
    token,
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function followAccount(
  token: string,
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonRelationship> {
  return request<MastodonRelationship>(apiUrl(instanceUrl, `/accounts/${id}/follow`), {
    token,
    method: 'POST',
  });
}

export function unfollowAccount(
  token: string,
  id: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonRelationship> {
  return request<MastodonRelationship>(apiUrl(instanceUrl, `/accounts/${id}/unfollow`), {
    token,
    method: 'POST',
  });
}

export function fetchRelationships(
  token: string,
  ids: string[],
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonRelationship[]> {
  const idsQuery = ids.map((id) => `id[]=${encodeURIComponent(id)}`).join('&');
  return request<MastodonRelationship[]>(
    apiUrl(instanceUrl, `/accounts/relationships?${idsQuery}`),
    { token },
  );
}

export function verifyCredentials(
  token: string,
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonAccount> {
  return request<MastodonAccount>(apiUrl(instanceUrl, '/accounts/verify_credentials'), {
    token,
  });
}

// ── OAuth endpoints (Phase 4) ──────────────────────────────────────

export function registerApp(
  params: {
    client_name: string;
    redirect_uris: string;
    scopes: string;
    website?: string;
  },
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonApplication> {
  return request<MastodonApplication>(`${instanceUrl}/api/v1/apps`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function obtainToken(
  params: {
    grant_type: string;
    code?: string;
    client_id: string;
    client_secret: string;
    redirect_uri: string;
  },
  instanceUrl = DEFAULT_INSTANCE,
): Promise<MastodonToken> {
  return request<MastodonToken>(`${instanceUrl}/oauth/token`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export function revokeToken(
  params: {
    client_id: string;
    client_secret: string;
    token: string;
  },
  instanceUrl = DEFAULT_INSTANCE,
): Promise<void> {
  return request<void>(`${instanceUrl}/oauth/revoke`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
}
