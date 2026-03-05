# Mastodon OAuth Research

## TASK-29 Deliverable

Research into Mastodon OAuth 2.0 for Forkiverse JKLB (a browser SPA).

---

## 1. OAuth Flow Overview

Mastodon uses standard OAuth 2.0 with dynamic client registration:

```
1. Register app    →  POST /api/v1/apps         → get client_id + client_secret
2. Redirect user   →  GET /oauth/authorize       → user approves
3. Exchange code   →  POST /oauth/token          → get access_token
4. Use token       →  Authorization: Bearer xxx  → API calls
```

## 2. Dynamic App Registration

Mastodon supports dynamic registration — no pre-registration needed.

```
POST /api/v1/apps
Content-Type: application/x-www-form-urlencoded

client_name=jklb+Forkiverse
redirect_uris=https://your-domain.com/oauth/callback
scopes=read write:favourites write:statuses write:follows
website=https://your-domain.com
```

Response:
```json
{
  "id": "12345",
  "name": "jklb Forkiverse",
  "client_id": "abc123...",
  "client_secret": "def456...",
  "client_secret_expires_at": 0,
  "redirect_uris": ["https://your-domain.com/oauth/callback"],
  "scopes": ["read", "write:favourites", "write:statuses", "write:follows"]
}
```

The Forkiverse runs Mastodon 4.5.7, which supports this endpoint.

## 3. Authorization URL

```
GET https://theforkiverse.com/oauth/authorize
  ?client_id={client_id}
  &redirect_uri={redirect_uri}
  &response_type=code
  &scope=read+write:favourites+write:statuses+write:follows
  &state={random_state}
  &code_challenge={pkce_challenge}
  &code_challenge_method=S256
```

User sees Mastodon's authorization page, approves, and is redirected back with `?code=xxx&state=yyy`.

## 4. Token Exchange

```
POST https://theforkiverse.com/oauth/token
Content-Type: application/x-www-form-urlencoded

grant_type=authorization_code
code={authorization_code}
client_id={client_id}
client_secret={client_secret}
redirect_uri={redirect_uri}
code_verifier={pkce_verifier}
```

Response:
```json
{
  "access_token": "xyz789...",
  "token_type": "Bearer",
  "scope": "read write:favourites write:statuses write:follows",
  "created_at": 1234567890
}
```

Note: Mastodon access tokens **do not expire** (configured with `access_token_expires_in nil`).

## 5. Token Revocation

```
POST https://theforkiverse.com/oauth/revoke

client_id={client_id}
client_secret={client_secret}
token={access_token}
```

## 6. Scopes Needed

| Scope | Why |
|---|---|
| `read` | Feed, notifications, account info, thread context |
| `write:favourites` | Like/unlike posts |
| `write:statuses` | Create posts, replies, quotes |
| `write:follows` | Follow/unfollow users |

Minimal scope set. We avoid broad `write` to limit permission surface.

## 7. The Big Question: Can This Work Client-Side?

**Yes — no Cloudflare Worker needed.**

### Why client_secret isn't really secret here

Unlike traditional OAuth (where one client_secret is shared across all users), Mastodon's dynamic registration means:

- Each browser install calls `POST /api/v1/apps` and gets its **own unique** `client_id` + `client_secret`
- The secret is per-install, not per-app — it's not a shared credential
- Storing it in localStorage is the standard practice for Mastodon SPAs
- This is exactly what production Mastodon SPAs do (Elk, Phanpy, Pinafore, Sengi, etc.)

### PKCE adds defense in depth

Mastodon 4.3+ supports PKCE (`S256`). The Forkiverse (4.5.7) supports it. We should use it:

- Generate random `code_verifier` per login attempt
- Hash it to `code_challenge` for the authorization URL
- Send `code_verifier` with the token exchange
- Prevents authorization code interception even if someone sees the redirect

### Recommended approach

1. On first login: `POST /api/v1/apps` → store `client_id`/`client_secret` in localStorage
2. On subsequent logins: reuse stored credentials (they don't expire)
3. Always use PKCE
4. All in the browser — no server component needed

## 8. Implementation Plan for TASK-30/31/32

### auth.ts (TASK-30 + 31)

```typescript
// Storage keys
const STORAGE_KEY_CLIENT = 'forkiverse_oauth_client';
const STORAGE_KEY_TOKEN = 'forkiverse_oauth_token';
const STORAGE_KEY_PKCE = 'forkiverse_oauth_pkce';

// 1. Register app (or load from storage)
async function getOrRegisterApp(instanceUrl: string): Promise<{client_id: string, client_secret: string}>

// 2. Generate PKCE challenge
function generatePKCE(): { verifier: string, challenge: string }

// 3. Start login — redirect to Mastodon
function startLogin(handle: string): void

// 4. Handle callback — exchange code for token
async function handleOAuthCallback(code: string, state: string): Promise<string>

// 5. Verify token
async function verifyToken(instanceUrl: string, token: string): Promise<MastodonAccount>

// 6. Revoke token
async function revokeToken(): Promise<void>
```

### AuthContext.tsx (TASK-32)

- On mount: check URL for `?code=` param (OAuth callback)
- On mount: check localStorage for existing token, verify with `/api/v1/accounts/verify_credentials`
- Expose: `login(handle)`, `logout()`, `isAuthenticated`, `profile`

### LoginModal.tsx (TASK-33)

- Input placeholder: "username@instance or username"
- No `@` in input → assume `@theforkiverse.com`
- Submit calls `login(handle)` → redirects to Mastodon auth page

## 9. Security Considerations

| Risk | Mitigation |
|---|---|
| Token in localStorage | Standard for SPAs; tokens don't expire but can be revoked |
| client_secret in browser | Per-install secret, not shared; PKCE prevents code interception |
| XSS stealing token | Standard XSS protections apply; same risk as any SPA |
| CSRF on callback | `state` parameter validated on return |
| Open redirect | `redirect_uri` validated by Mastodon against registered URI |

## 10. Answers to TASK-29 Questions

1. **Flow:** Standard OAuth 2.0 authorization code with PKCE
2. **Pre-registration needed?** No — dynamic registration via `POST /api/v1/apps`
3. **App registration:** Works, returns client_id + client_secret
4. **Authorization URL:** Standard format with PKCE support
5. **Token exchange:** `POST /oauth/token` with code + client credentials + PKCE verifier
6. **Scopes:** `read write:favourites write:statuses write:follows`
7. **Client-side only?** YES — no server component needed. Dynamic registration means client_secret is per-install, not shared. PKCE adds security.
8. **Cloudflare Worker?** NOT NEEDED for auth. The JKLB spec allows a thin worker, but we don't need one.

## FLAG FOR JAKE

Good news: **no Cloudflare Worker needed for OAuth**. The token exchange works entirely in the browser because each install gets its own client credentials via dynamic registration. This is the standard pattern used by Elk, Phanpy, and every other Mastodon SPA.

PKCE is supported (Forkiverse runs 4.5.7) and we'll use it for defense in depth.

This means TASK-30, 31, 32, 33 can all proceed without any server-side work.
