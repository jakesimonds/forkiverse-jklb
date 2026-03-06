# Forkiverse JKLB — Implementation Plan

Updated: 2026-03-05

> Port of JKLB to ActivityPub / Mastodon, targeting **The Forkiverse** (theforkiverse.com).
> Strategy: Tear down AT Proto → rebuild with Mastodon API → static beauty first → auth → live data.
>
> Reference: `russAbbot/specs/core/jklb-spec.md` (the JKLB spec) and `russAbbot/specs/core/adapter.ts` (the adapter interface).

## Target instance

**The Forkiverse** — `https://theforkiverse.com`
- Mastodon 4.5.7 instance (~10K users, ~39K posts, ~16K federated domains)
- **CORS: wide open** (`Access-Control-Allow-Origin: *`) — no proxy needed
- Public API: `/api/v1/timelines/public`, `/api/v1/accounts/:id/statuses`, etc.

---

## Architecture Decision: Adapter Pattern

The core specs define a `NetworkAdapter` interface (`russAbbot/specs/core/adapter.ts`). Rather than doing scattered find-and-replace of AT Proto calls, we'll:

1. **Create a Mastodon adapter** implementing the `NetworkAdapter` interface
2. **Create a thin adapter bridge** that maps `NetworkAdapter` → the existing internal types (`Post`, `PostAuthor`, `FeedItem`, etc.)
3. **Replace AT Proto imports** in hooks/lib files with adapter calls
4. **Gradually migrate** the internal types toward `JKLBPost`/`JKLBAuthor` over time (not required for Tier 1)

This means the UI components (PostCard, MediaEmbed, RichText, etc.) stay mostly untouched — they already consume the internal `Post` type. The adapter bridge handles translation.

---

## Dependency Graph (High Level)

```
TEARDOWN (Phase 0)
    ↓
FOUNDATION (Phase 1) — types, adapter, client, HTML parser
    ↓
STATIC BEAUTY (Phase 2) — fixtures, transforms, wire to UI, make it look great
    ↓
COMPILATION & POLISH (Phase 3) — fix errors, verify, brand
    ↓
    ★ MILESTONE 1: Static data, looks beautiful, J/K works ★
    ↓
AUTH (Phase 4) — Mastodon OAuth, login flow
    ↓
LIVE FEED (Phase 5) — replace fixtures with live API, pagination
    ↓
    ★ MILESTONE 2: Logged in, live feed, read-only ★
    ↓
WRITE ACTIONS (Phase 6) — like, boost, reply, quote, follow
    ↓
    ★ MILESTONE 3: Tier 2 — Participant (JKLB-compliant) ★
    ↓
BEGINNING FLOW (Phase 7) — notifications, Chorus
    ↓
END FLOW (Phase 8) — end screen, award nomination, stats
    ↓
THREADS & PROFILES (Phase 9) — thread view, profile hover
    ↓
    ★ MILESTONE 4: Tier 3 — Full JKLB ★
    ↓
FINAL POLISH (Phase 10) — deploy, test, edge cases
```

---

## Phase 0: Teardown — Rip Out AT Proto

Aggressive removal of everything AT Protocol-specific. Leave broken imports — later phases fix them.

---

- [x] TASK-01: Delete AT Proto infrastructure directories

  **Complexity:** Trivial
  **What to do:**
  1. Delete `mobile/` directory (React Native, AT Proto-specific)
  2. Delete `functions/` directory (Cloudflare Workers for OAuth, awards, nominations)
  3. Delete `claimAward/` directory
  4. Delete `public/oauth-client-metadata.json` and `public/.well-known/` if they exist
  5. Delete `src/claim/` directory

  **Verify:** Directories gone. Git status shows deletions.

---

- [x] TASK-02: Remove AT Proto npm packages

  **Complexity:** Trivial
  **What to do:**
  1. `npm uninstall @atproto/api @atproto/oauth-client-browser`
  2. `npm install` to clean lock file
  3. Also remove `@dasl/tiles` (AT Proto tiles feature) and `dom-to-image-more` (award screenshot feature — may readd later)

  **Verify:** `npm ls` shows no @atproto packages. `package.json` clean.

---

- [x] TASK-03: Gut auth.ts — replace with empty shell

  **Complexity:** Low
  **File:** `src/lib/auth.ts`

  Replace the entire file with an empty adapter-shaped shell:
  ```typescript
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
  ```

  **Verify:** File compiles in isolation.

---

- [x] TASK-04: Gut AuthContext.tsx — always unauthenticated

  **Complexity:** Low
  **File:** `src/lib/AuthContext.tsx`

  Strip OAuth. Replace with a context that:
  1. Always returns `isAuthenticated: false`
  2. Has no `Agent` type (remove `@atproto/api` import)
  3. `login()` and `logout()` are no-ops
  4. `isInitializing` immediately goes false
  5. Keep the same interface shape so downstream code compiles

  **Verify:** No `@atproto` imports. App can render without login prompt.

---

- [x] TASK-05: Gut actions.ts — all write operations become no-ops

  **Complexity:** Low
  **File:** `src/lib/actions.ts`

  Replace every function with a no-op that returns a "not implemented" result:
  - `toggleLike()` → returns `{ success: false, isLiked: false, error: 'Read-only mode' }`
  - `toggleRepost()` → same pattern
  - `createReply()` → same
  - `createQuotePost()` → same
  - `createPost()` → same
  - `unfollowAuthor()` → same
  - `toggleFollow()` → same
  - `createAwardNominationPost()` → same

  Remove all `@atproto/api` imports. Remove `RichText`, `Agent` types.

  **Verify:** No AT Proto imports. All exports still exist with same signatures (minus Agent param).

---

- [x] TASK-06: Gut feed.ts — remove AT Proto fetching, keep utilities

  **Complexity:** Medium
  **File:** `src/lib/feed.ts`

  **Keep:** All the pure utility functions (deduplication, filtering, FeedItem wrappers, reply collapsing). These are protocol-agnostic.

  **Remove:**
  - `import { Agent } from '@atproto/api'`
  - `parseBskyUrl()`, `bskyUrlToAtUri()`
  - `transformFeedViewPost()` (AT Proto-specific transform)
  - `transformPostView()` (AT Proto-specific)
  - `fetchChronoFeed()`, `fetchChorusFeed()`, `fetchAlgoFeed()`, `fetchPublicDiscoverFeed()`
  - `fetchTestPosts()`, `fetchPostReplies()`
  - `createPublicAgent()`
  - Test fixture imports

  **Verify:** No `@atproto` imports. Utility functions still exported.

---

- [x] TASK-07: Gut remaining AT Proto-dependent files

  **Complexity:** Low-Medium
  **Files:** Multiple

  These files all import `Agent` from `@atproto/api`. Gut the network-specific parts:

  1. **`src/lib/thread.ts`** — Remove `Agent` import, `transformThreadPostView()`, `fetchThreadContext()`, `fetchThreadContextCached()`. Keep `isThreadPost()`. Replace fetch functions with stubs returning empty arrays.

  2. **`src/lib/chorus.ts`** — Remove `Agent` import, `refreshChorusFromNotifications()`. Keep pure state management functions (`createInitialChorusState`, `addMemberToChorus`, `isMemberInChorus`, etc.).

  3. **`src/lib/embed-utils.ts`** — Remove `extractLinkFacets()` (AT Proto facet-specific). Keep `transformEmbed()` but it'll need rewriting later. For now, make it return `undefined`.

  4. **`src/lib/pds.ts`** — Delete entirely (PDS queries are AT Proto-specific).

  5. **`src/lib/saved-feeds.ts`** — Delete or gut (AT Proto feed generators).

  6. **`src/lib/tenor.ts`** — Keep (GIF detection is protocol-agnostic).

  7. **`src/lib/test-fixtures.ts`** — Delete (AT Proto test data).

  8. **`src/lib/session.ts`** — Keep the session tracking functions (postsViewed counter, etc.) — these are protocol-agnostic.

  **Verify:** No file in `src/lib/` imports `@atproto`.

---

- [x] TASK-08: Gut AT Proto-dependent hooks

  **Complexity:** Medium
  **Files:** Multiple hooks

  1. **`src/hooks/useFeed.ts`** — Remove all AT Proto fetch calls. Replace `fetchInitialData()` with a stub that sets empty feed. Remove `Agent` type. Keep the navigation callbacks and state management.

  2. **`src/hooks/usePostActions.ts`** — All action callbacks become no-ops. Remove `Agent`.

  3. **`src/hooks/useThread.ts`** — Remove `Agent`, stub fetch. Keep the thread view state management.

  4. **`src/hooks/useBeginning.ts`** — Remove `Agent`, stub notification fetch. Keep the stage sequencing logic.

  5. **`src/hooks/useAuthorBanner.ts`** — Remove `Agent` (fetches banners via AT Proto). Stub to no-op.

  6. **`src/hooks/useAvailableFeeds.ts`** — Remove `Agent` (fetches AT Proto feed generators). Return empty array.

  7. **`src/hooks/useUnreadNotifications.ts`** — Remove `Agent`. Stub to always return 0 unread.

  8. **`src/hooks/useAtmosphereReport.ts`** — Remove AT Proto PDS scanning. Return empty.

  9. **`src/hooks/useBackgroundMusic.ts`** — Remove AT Proto PDS music fetch. Keep the audio playback logic.

  **Verify:** No hook file imports `@atproto`.

---

- [x] TASK-09: Gut AT Proto-dependent components

  **Complexity:** Low-Medium
  **Files:** Components that directly reference AT Proto types

  1. **`src/components/beginning/BeginningView.tsx`** — Remove `Agent` props. Keep the UI shell.
  2. **`src/components/beginning/BeginningPostCard.tsx`** — Remove `Agent`. Keep display logic.
  3. **`src/components/beginning/UnactionableItemsView.tsx`** — Remove `Agent`. Keep display.
  4. **`src/components/beginning/NewFollowerCard.tsx`** — Remove `Agent`. Keep display.
  5. **`src/components/NotificationHover.tsx`** — Remove `Agent`. Keep display.
  6. **`src/components/ComposerPanel.tsx`** — Remove `Agent`, `RichText`. Stub submit to no-op.
  7. **`src/components/AwardNominationPanel.tsx`** — Remove `Agent`. Stub share to no-op.

  **Verify:** No component file imports `@atproto`.

---

- [x] TASK-10: Remove `@dasl/tiles` and TileFrame component

  **Complexity:** Trivial
  **Files:** `src/components/TileFrame.tsx`, `src/lib/tiles.ts`, `src/dasl-tiles.d.ts`

  Delete these files. Remove any imports of TileFrame from other components. The DASL tiles feature is AT Proto-specific.

  **Verify:** No references to TileFrame or `@dasl/tiles` in codebase.

---

- [x] TASK-11: Verify zero AT Proto references remain

  **Complexity:** Trivial
  **What to do:**
  1. `grep -r "@atproto" src/` — should return nothing
  2. `grep -r "atproto" src/` — should return nothing (or only comments)
  3. `grep -r "bsky\." src/` — should return nothing (or only comments about the port)
  4. `grep -r "bluesky" src/ -i` — should return nothing visible to users
  5. `grep -r "Agent" src/ --include="*.ts" --include="*.tsx"` — only local types, not `@atproto/api`

  Fix any stragglers.

  **Verify:** All greps clean. No AT Proto ghosts.

---

## Phase 1: Foundation — Mastodon Types, Client, HTML Parser

Build the new protocol layer before touching the UI.

---

- [x] TASK-12: Create Mastodon API types

  **Complexity:** Low
  **File:** `src/lib/mastodon-types.ts`

  Define TypeScript interfaces matching the Mastodon API response shapes:
  - `MastodonStatus` (posts)
  - `MastodonAccount` (profiles)
  - `MastodonMediaAttachment` (images, video, audio)
  - `MastodonCard` (link previews)
  - `MastodonMention`, `MastodonTag`, `MastodonEmoji`
  - `MastodonField`, `MastodonPoll`
  - `MastodonNotification` (for future Beginning flow)
  - `MastodonContext` (thread ancestors + descendants)
  - `MastodonApplication` (for auth)
  - `MastodonToken` (OAuth token response)

  Use the data shape reference from the current plan and live API responses.

  **Verify:** File compiles with `npx tsc --noEmit`.

---

- [x] TASK-13: Create Mastodon REST API client

  **Complexity:** Medium
  **File:** `src/lib/mastodon-client.ts`

  REST client for the Mastodon API. Starts read-only (no auth), upgradeable later.

  ```typescript
  const DEFAULT_INSTANCE = 'https://theforkiverse.com';

  // Public endpoints (no auth needed)
  fetchPublicTimeline(params?: { local?: boolean; limit?: number; max_id?: string }): Promise<MastodonStatus[]>
  fetchStatus(id: string): Promise<MastodonStatus>
  fetchStatusContext(id: string): Promise<MastodonContext>
  fetchAccount(id: string): Promise<MastodonAccount>
  fetchAccountStatuses(id: string, params?: { limit?: number; max_id?: string }): Promise<MastodonStatus[]>

  // Auth endpoints (Phase 4)
  fetchHomeTimeline(token: string, params?): Promise<MastodonStatus[]>
  fetchNotifications(token: string, params?): Promise<MastodonNotification[]>
  favouriteStatus(token: string, id: string): Promise<MastodonStatus>
  // etc.
  ```

  Include proper error handling, timeout, and response type validation.

  **Verify:** Can `fetch('https://theforkiverse.com/api/v1/timelines/public?limit=1')` from browser console.

---

- [x] TASK-14: Create HTML-to-text parser for Mastodon content

  **Complexity:** Medium (the biggest new thing)
  **File:** `src/lib/mastodon-html.ts`

  Mastodon returns `content` as sanitized HTML. We need plain text + facets.

  ```typescript
  interface ParsedContent {
    text: string;
    linkFacets: RichLinkFacet[];
    mentionFacets: MentionFacet[];
    hashtagFacets: HashtagFacet[];
  }

  function parseMastodonHTML(html: string): ParsedContent;
  ```

  Handle:
  - `<p>` → newlines between paragraphs
  - `<br>` → newline
  - `<a href="...">` → extract links with byte positions
  - `<span class="h-card">` → extract @mentions
  - `<span class="hashtag">` → extract #hashtags
  - `<span class="invisible">` / `<span class="ellipsis">` → use full URL from href, not truncated display
  - Strip all other HTML tags

  Use browser-native `DOMParser` — no heavy library needed.

  **Verify:** Test with real Forkiverse HTML content. Links produce correct facets. Mentions show as `@user@instance`.

---

- [x] TASK-15: Create Mastodon → Post transformer

  **Complexity:** Medium
  **File:** `src/lib/mastodon-transform.ts`

  Core protocol bridge: `MastodonStatus` → internal `Post` type.

  ```typescript
  function transformStatus(status: MastodonStatus): Post;
  function transformAccount(account: MastodonAccount): PostAuthor;
  ```

  Mapping:
  - `Post.uri` = `"mastodon:${status.id}"`
  - `Post.cid` = `status.id`
  - `Post.author` = transformed account
  - `Post.text` = `parseMastodonHTML(status.content).text`
  - `Post.linkFacets` = from HTML parser
  - `Post.indexedAt` = `status.created_at` (already ISO 8601!)
  - `Post.embed` = from media_attachments, card, quote fields
  - `Post.replyParent` = from `in_reply_to_id`
  - `Post.repostReason` = from `reblog` field (recursive transform)
  - `Post.isLiked` = `status.favourited ?? false`
  - `Post.isReposted` = `status.reblogged ?? false`
  - Author banner: skip if it's the default `missing.png`

  **Verify:** Transform a real Forkiverse status. All fields populated. Embeds correct.

---

## Phase 2: Static Beauty — Fixture Data, Wire to UI

*"Make it look pretty with real data, but static data."*

---

- [x] TASK-16: Collect fixture data from The Forkiverse

  **Complexity:** Medium
  **File:** `scripts/collect-fixtures.ts` → outputs `src/lib/mastodon-fixtures.json`

  Script that fetches ~25 posts covering all content types:
  - TEXT_ONLY, WITH_IMAGE, MULTI_IMAGE, WITH_VIDEO
  - WITH_CARD (link preview), WITH_MENTIONS, WITH_TAGS
  - REPLY, REBLOG, SENSITIVE, WITH_POLL
  - Posts from local users AND federated users

  Prefer local Forkiverse posts (community feel) over federated noise.

  **Verify:** Fixture file has 20+ posts, all categories covered.

---

- [x] TASK-17: Wire fixture data into useFeed

  **Complexity:** Medium
  **File:** `src/hooks/useFeed.ts`, `src/lib/feed.ts`

  On mount:
  1. Import fixtures JSON
  2. Transform via `transformStatus()` for each
  3. Wrap as `FeedItem[]`
  4. Set as feed items

  Keep all the existing navigation logic (goToNextPost, goToPreviousPost, etc.).

  **Verify:** App loads. Feed items appear. J/K navigates.

---

- [x] TASK-18: Update embed-utils.ts for Mastodon embeds

  **Complexity:** Medium
  **File:** `src/lib/embed-utils.ts`

  Rewrite `transformEmbed()` to handle Mastodon data shapes:
  - `media_attachments` where type='image' → `PostEmbed.type = 'images'`
  - `media_attachments` where type='video'/'gifv' → `PostEmbed.type = 'video'`
  - `card` object → `PostEmbed.type = 'external'`
  - `reblog` → `repostReason` (handled in transformer, not embed)
  - `quote` → `PostEmbed.type = 'record'`

  Rewrite `extractLinkFacets()` to work with the HTML parser output instead of AT Proto facets.

  **Verify:** Image posts show images. Video posts show video. Link previews render.

---

- [x] TASK-19: Update post-utils.ts for Mastodon URLs

  **Complexity:** Low
  **File:** `src/lib/post-utils.ts`

  - `buildPostUrl(post)` → return the status's `url` field (already a full URL from API)
  - `buildProfileUrl(author)` → use author's stored URL, or construct `https://theforkiverse.com/@${handle}`
  - V key should open the Mastodon post URL
  - O key should still open the first link in post text

  **Verify:** V key opens correct Mastodon URL.

---

- [x] TASK-20: Update PostCard for Mastodon content

  **Complexity:** Low
  **File:** `src/components/PostCard.tsx`

  Mostly should work already since it consumes the `Post` type. Check:
  1. Author handle displays correctly (includes `@instance` for remote users)
  2. Reblog/repost reason banner shows correctly
  3. Media grid works with Mastodon image URLs
  4. Link previews render from Mastodon `card` data
  5. No Bluesky-specific string literals

  **Verify:** All fixture post types render correctly.

---

- [x] TASK-21: Update RichText component for Mastodon facets

  **Complexity:** Medium
  **File:** `src/components/RichText.tsx`

  The RichText component renders post text with highlighted links. Ensure it works with:
  1. Link facets from the HTML parser (byte positions)
  2. Mention facets — render as colored text, clickable to native profile URL
  3. Hashtag facets — render as colored text, clickable to native hashtag URL
  4. Multi-paragraph posts (newlines from `<p>` tags)

  **Verify:** Links highlighted and clickable. Mentions colored. Hashtags colored. Newlines render.

---

- [x] TASK-22: Update MediaEmbed and VideoPlayer for Mastodon media

  **Complexity:** Low-Medium
  **Files:** `src/components/MediaEmbed.tsx`, `src/components/VideoPlayer.tsx`, `src/components/MediaGrid.tsx`

  Mastodon media attachments have different URL structures than AT Proto:
  - Images: `url` (full) and `preview_url` (thumbnail) — map to `PostImage`
  - Video: direct MP4 URL (not HLS playlist). VideoPlayer may need to handle direct MP4 in addition to HLS.
  - GIFv: treated as auto-looping video in Mastodon
  - Audio: new type — may need basic audio player or skip for now

  **Verify:** Images load. Videos play. GIFs auto-loop.

---

- [x] TASK-23: Update LinkPreview for Mastodon cards

  **Complexity:** Low
  **File:** `src/components/LinkPreview.tsx`

  Mastodon's `card` field maps cleanly to `PostExternal`:
  - `card.url` → `external.uri`
  - `card.title` → `external.title`
  - `card.description` → `external.description`
  - `card.image` → `external.thumb`

  Verify the component handles null image (some cards have no image).

  **Verify:** Link previews display with title, description, and thumbnail.

---

- [x] TASK-24: Handle Mastodon reblogs (boosts)

  **Complexity:** Low
  **File:** `src/lib/mastodon-transform.ts`, `src/components/PostCard.tsx`

  Mastodon reblogs are a nested full status:
  ```json
  { "reblog": { /* full status object */ }, "account": { /* booster */ } }
  ```

  Transform:
  1. The outer status becomes `repostReason.by` (the person who boosted)
  2. The inner `reblog` status becomes the actual post content
  3. PostCard already handles `repostReason` — verify it displays "Boosted by @handle"

  **Verify:** Reblog posts show the original content with "Boosted by" indicator.

---

## Phase 3: Compilation & Polish

---

- [x] TASK-25: Fix TypeScript compilation errors

  **Complexity:** Medium (depends on cascade)
  **Files:** Follow the compiler

  Run `npx tsc --noEmit` and fix every error. Common issues:
  - Dead imports from removed packages
  - Type mismatches in new transformers
  - Missing fields on Post objects
  - Unused variables from stripped features
  - `Agent` type references in App.tsx or other orchestration files

  **Verify:** `npx tsc --noEmit` exits with 0 errors.

---

- [x] TASK-26: Verify dev server and visual inspection

  **Complexity:** Low
  **What to do:**
  1. `npm run dev`
  2. Verify: posts load from fixtures
  3. J/K navigates between posts
  4. Images display correctly
  5. Link previews display
  6. Video plays (if fixture has video)
  7. V key opens Mastodon URL
  8. Reblog posts show boost indicator
  9. No console errors

  Fix any runtime issues.

  **Verify:** Manual confirmation or screenshots of all content types rendering.

---

- [x] TASK-27: Update branding and settings

  **Complexity:** Low
  **Files:** `src/lib/settings.ts`, `src/lib/config.ts`, `src/types/index.ts`, various components

  1. Change localStorage key prefix from `russabbot_` to `forkiverse_` in `STORAGE_KEYS`
  2. Update `document.title` to "jklb — Forkiverse"
  3. Remove `KNOWN_FEEDS` (AT Proto feed generator URIs)
  4. Update any visible "Bluesky" or "ATProto" text to "Forkiverse" / "Mastodon"
  5. Remove feed selector options that don't apply (algorithmic feeds) from settings
  6. Remove `wrangler.toml` bindings that reference AT Proto services

  **Verify:** Page title correct. No Bluesky references visible. Settings clean.

---

- [x] TASK-28: Stub Beginning/End flows for read-only mode

  **Complexity:** Low
  **Files:** `src/hooks/useBeginning.ts`, `src/hooks/useEndFlow.ts`, `src/components/AppLayout.tsx`

  For Milestone 1 (static data), Beginning and End should gracefully skip:
  1. Beginning: immediately transitions to Middle (no notifications to show)
  2. End: shows the end grid with "Another Session" and basic stats
  3. Middle card: hide feed selector dropdown (no algo feeds), keep post count slider
  4. Hide chorus avatars (empty without notifications)

  **Verify:** App goes straight to Middle flow. E key shows End screen. No broken UI.

---

★ **MILESTONE 1: Static data, looks beautiful, J/K works** ★

Jake manually tests. Then we proceed to auth.

---

## Phase 4: Authentication — Mastodon OAuth

*"Get the auth stuff working so a person can log in."*

---

- [x] TASK-29: Research Mastodon OAuth flow

  **Complexity:** Research only — no code changes
  **Deliverable:** `specs/mastodon-oauth-research.md`

  Research and document:
  1. Mastodon OAuth 2.0 flow (register app → redirect → token)
  2. Does The Forkiverse require app pre-registration, or can we use dynamic registration?
  3. `POST /api/v1/apps` to register (client_name, redirect_uris, scopes)
  4. Authorization URL: `GET /oauth/authorize?client_id=...&redirect_uri=...&response_type=code&scope=read+write`
  5. Token exchange: `POST /oauth/token`
  6. Scopes needed: `read` (for feed, notifications), `write:favourites`, `write:statuses`, `write:follows`
  7. Can we do this purely client-side (like AT Proto OAuth) or do we need a server-side component for the client secret?
  8. If server-side needed: Cloudflare Worker for token exchange (minimal)

  **FLAG FOR JAKE:** Mastodon OAuth typically requires a `client_secret` for the token exchange. This means we likely need a thin Cloudflare Worker to handle the token exchange. Is that acceptable? (The JKLB spec says a thin worker is fine.)

  **Verify:** Research doc exists with clear answers.

---

- [x] TASK-30: Implement Mastodon OAuth — app registration + redirect

  **Complexity:** Medium
  **File:** `src/lib/auth.ts`

  Implement:
  1. `registerApp(instanceUrl)` — `POST /api/v1/apps` to get `client_id` and `client_secret`
  2. Store `client_id`/`client_secret` in localStorage (per-instance)
  3. `startLogin(handle)` — parse instance from handle (`user@instance.com`), register app if needed, redirect to authorization URL
  4. Handle the default case: if handle has no `@`, assume `theforkiverse.com`

  **Verify:** Clicking login redirects to Mastodon authorization page.

---

- [x] TASK-31: Implement Mastodon OAuth — token exchange

  **Complexity:** Medium-High
  **Files:** `src/lib/auth.ts` and possibly `functions/api/oauth-token.ts`

  After the user authorizes, Mastodon redirects back with a `code` parameter.

  **If client-side works** (some instances allow it):
  - `POST /oauth/token` with `grant_type=authorization_code`, `code`, `client_id`, `client_secret`, `redirect_uri`
  - Store access token in localStorage

  **If server-side needed** (client_secret can't be in browser):
  - Create a Cloudflare Worker at `functions/api/oauth-token.ts`
  - Worker stores the client_secret and proxies the token exchange
  - Client sends code to worker, worker returns access token

  **Verify:** After redirect, user has a valid access token. API calls work.

---

- [x] TASK-32: Update AuthContext for Mastodon sessions

  **Complexity:** Medium
  **File:** `src/lib/AuthContext.tsx`

  Wire up the real auth flow:
  1. On mount: check for OAuth callback (`code` param in URL). If present, exchange for token.
  2. On mount: check localStorage for existing token. If present, verify it works (`GET /api/v1/accounts/verify_credentials`).
  3. `login(handle)` → calls `startLogin()` from auth.ts
  4. `logout()` → revoke token (`POST /oauth/revoke`), clear localStorage
  5. Set `profile` from `verify_credentials` response (display_name, avatar, handle)
  6. Set `isAuthenticated: true` when token is valid

  **Verify:** Login flow works end-to-end. Profile info displays. Logout clears session.

---

- [x] TASK-33: Update LoginModal for Mastodon handles

  **Complexity:** Low
  **File:** `src/components/LoginModal.tsx`

  1. Update placeholder text: "username@instance or username" (instead of "handle.bsky.social")
  2. If user enters just a username (no @), append `@theforkiverse.com`
  3. Update any helper text to reference Mastodon/Forkiverse
  4. Remove any AT Proto-specific instructions

  **Verify:** Login form accepts Mastodon handles. Submitting triggers OAuth redirect.

---

## Phase 5: Live Feed — Replace Fixtures with API

---

- [x] TASK-34: Wire live public timeline into useFeed

  **Complexity:** Medium
  **File:** `src/hooks/useFeed.ts`

  Replace fixture loading with live API call:
  1. **Unauthenticated:** `fetchPublicTimeline({ local: true, limit: 40 })`
  2. **Authenticated:** `fetchHomeTimeline(token, { limit: 100 })` (user's following feed)
  3. Transform results via `transformStatus()`
  4. Apply reply filtering and dedup
  5. Fall back to fixtures if API fails

  **Verify:** App shows live posts from The Forkiverse. Posts update on refresh.

---

- [x] TASK-35: Implement pagination (load more)

  **Complexity:** Low-Medium
  **File:** `src/hooks/useFeed.ts`

  Mastodon uses `max_id` for pagination (pass the last post's ID):
  1. When user approaches end of feed (e.g., 5 posts from end), trigger fetch
  2. `fetchPublicTimeline({ max_id: lastPostId, limit: 40 })`
  3. Transform, dedup, append to feed
  4. Or: when post budget exhausted, auto-transition to End

  **Verify:** "Load more" fetches next page. No duplicates.

---

- [x] TASK-36: Wire authenticated feed selector

  **Complexity:** Low
  **File:** `src/hooks/useAvailableFeeds.ts`, `src/components/SectionCard.tsx`

  Mastodon has limited feed options:
  - "Home" (following feed — requires auth)
  - "Local" (public local timeline — no auth needed)
  - "Federated" (public federated timeline — no auth needed)

  Update the Middle card dropdown to show these instead of AT Proto feed generators.

  **Verify:** Dropdown shows Local/Federated (always) and Home (when logged in). Selecting changes feed.

---

★ **MILESTONE 2: Logged in, live feed, read-only** ★

---

## Phase 6: Write Actions

The API functions already exist in `mastodon-client.ts` (`favouriteStatus`, `unfavouriteStatus`, `reblogStatus`, `unreblogStatus`, `createStatus`, `followAccount`, `unfollowAccount`). The stubs in `actions.ts` just need to call them. The main plumbing: actions need an access token, which currently doesn't flow from AuthContext → usePostActions → actions.ts.

**Internal post URIs** use the format `mastodon:{statusId}`. Actions must extract the numeric ID: `post.uri.replace('mastodon:', '')` or equivalently `post.cid` (which is already the raw status ID).

---

- [x] TASK-37: Thread access token into actions

  **Complexity:** Low
  **Files:** `src/lib/actions.ts`, `src/hooks/usePostActions.ts`, `src/App.tsx`

  This is the plumbing task — every write action needs the token.

  1. Add `accessToken: string` as the first param of every function in `actions.ts`: `toggleLike(accessToken, post)`, `toggleRepost(accessToken, post)`, `createReply(accessToken, post, text)`, `createQuotePost(accessToken, post, text)`, `toggleFollow(accessToken, authorDid, followUri)`, `unfollowAuthor(accessToken, userDid, authorDid)`
  2. Add `accessToken?: string` to `UsePostActionsParams` interface in `usePostActions.ts`
  3. In `App.tsx`, pass `accessToken: session?.accessToken` to `usePostActions()`
  4. In each handler inside `usePostActions`, pass `accessToken!` as the first arg to the action call (the `isAuthenticated` guard above ensures it exists)
  5. Keep the stub implementations returning `'Read-only mode'` for now — just thread the token through

  **Verify:** App builds. All existing behavior unchanged (still read-only). No TypeScript errors.

---

- [x] TASK-38: Implement like/unlike (favourite)

  **Complexity:** Low
  **File:** `src/lib/actions.ts`

  Replace the `toggleLike` stub with a real implementation:

  ```typescript
  import { favouriteStatus, unfavouriteStatus } from './mastodon-client';

  export async function toggleLike(accessToken: string, post: Post): Promise<ToggleLikeResult> {
    const statusId = post.cid; // raw Mastodon status ID
    try {
      if (post.isLiked) {
        await unfavouriteStatus(accessToken, statusId);
        return { success: true, isLiked: false };
      } else {
        await favouriteStatus(accessToken, statusId);
        return { success: true, isLiked: true, likeUri: statusId };
      }
    } catch (err) {
      return { success: false, isLiked: post.isLiked, likeUri: post.likeUri, error: String(err) };
    }
  }
  ```

  **Verify:** L key likes/unlikes posts. Check on theforkiverse.com that the favourite actually registered. Toast shows on error.

---

- [x] TASK-39: Implement boost/unboost (reblog)

  **Complexity:** Low
  **File:** `src/lib/actions.ts`

  Same pattern as TASK-38 but with `reblogStatus` / `unreblogStatus`.

  ```typescript
  export async function toggleRepost(accessToken: string, post: Post): Promise<ToggleRepostResult> {
    const statusId = post.cid;
    try {
      if (post.isReposted) {
        await unreblogStatus(accessToken, statusId);
        return { success: true, isReposted: false };
      } else {
        await reblogStatus(accessToken, statusId);
        return { success: true, isReposted: true, repostUri: statusId };
      }
    } catch (err) {
      return { success: false, isReposted: post.isReposted, repostUri: post.repostUri, error: String(err) };
    }
  }
  ```

  **Verify:** B key boosts/unboosts posts. Check on theforkiverse.com that the reblog registered.

---

- [x] TASK-40: Implement reply

  **Complexity:** Low
  **File:** `src/lib/actions.ts`

  Replace the `createReply` stub:

  ```typescript
  import { createStatus } from './mastodon-client';

  export async function createReply(accessToken: string, post: Post, text: string): Promise<CreateReplyResult> {
    const statusId = post.cid;
    try {
      const result = await createStatus(accessToken, {
        status: text,
        in_reply_to_id: statusId,
      });
      return { success: true, uri: `mastodon:${result.id}`, cid: result.id };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  }
  ```

  **Verify:** R key opens composer. Submitting creates a reply. Reply appears on theforkiverse.com under the original post.

---

- [x] TASK-41: Implement quote post

  **Complexity:** Low
  **File:** `src/lib/actions.ts`

  Replace the `createQuotePost` stub. Try `quote_id` first (Mastodon 4.x); fall back to URL-in-text if theforkiverse doesn't support it:

  ```typescript
  export async function createQuotePost(accessToken: string, quotedPost: Post, text: string): Promise<CreateQuotePostResult> {
    const statusId = quotedPost.cid;
    try {
      const result = await createStatus(accessToken, {
        status: text,
        quote_id: statusId,
      });
      return { success: true, uri: `mastodon:${result.id}`, cid: result.id };
    } catch (err) {
      // Fallback: include the post URL in the text body
      if (quotedPost.nativeUrl) {
        try {
          const fallbackResult = await createStatus(accessToken, {
            status: `${text}\n\n${quotedPost.nativeUrl}`,
          });
          return { success: true, uri: `mastodon:${fallbackResult.id}`, cid: fallbackResult.id };
        } catch (fallbackErr) {
          return { success: false, error: String(fallbackErr) };
        }
      }
      return { success: false, error: String(err) };
    }
  }
  ```

  **Verify:** Q key opens composer with quote context. Submitting creates the post on theforkiverse.com.

---

- [x] TASK-42: Implement follow/unfollow

  **Complexity:** Low
  **File:** `src/lib/actions.ts`

  Replace the `toggleFollow` and `unfollowAuthor` stubs:

  ```typescript
  import { followAccount, unfollowAccount } from './mastodon-client';

  export async function toggleFollow(accessToken: string, authorDid: string, currentFollowUri?: string): Promise<ToggleFollowResult> {
    try {
      if (currentFollowUri) {
        const rel = await unfollowAccount(accessToken, authorDid);
        return { success: true, isFollowing: rel.following };
      } else {
        const rel = await followAccount(accessToken, authorDid);
        return { success: true, isFollowing: rel.following, followUri: authorDid };
      }
    } catch (err) {
      return { success: false, isFollowing: !!currentFollowUri, followUri: currentFollowUri, error: String(err) };
    }
  }

  export async function unfollowAuthor(accessToken: string, _userDid: string, authorDid: string): Promise<UnfollowResult> {
    try {
      await unfollowAccount(accessToken, authorDid);
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  }
  ```

  Note: `authorDid` in Mastodon context is the account ID (numeric string), which is what `post.author.did` maps to from `transformAccount`.

  **Verify:** F key follows/unfollows. Check on theforkiverse.com that the relationship changed.

---

- [x] TASK-42b: Playwright test — verify write actions work

  **Complexity:** Low
  **File:** `e2e/write-actions.spec.ts`

  Write a Playwright test that reuses the OAuth debug flow (log in, wait for feed) then:
  1. Press `l` — verify the like indicator updates (no console error)
  2. Press `l` again — verify unlike works
  3. Press `b` — verify boost indicator updates
  4. Press `b` again — verify unboost works
  5. Capture all console warnings/errors and network 4xx/5xx

  Use the `.env` credentials (same as `oauth-debug.spec.ts`).

  **Verify:** Test passes. All actions produce 200 responses. No console errors.

---

★ **MILESTONE 3: Tier 2 — Participant (JKLB-compliant!)** ★

---

## Phase 7: Beginning Flow — Notifications & Chorus

---

- [x] TASK-43: Fetch Mastodon notifications

  **Complexity:** Medium
  **File:** `src/lib/notifications.ts` (rewrite), `src/hooks/useBeginning.ts`

  ```typescript
  GET /api/v1/notifications?types[]=favourite&types[]=reblog&types[]=follow&types[]=mention&limit=50
  ```

  Transform Mastodon notifications into the Beginning flow categories:
  - `type: 'favourite'` → likes on your posts
  - `type: 'reblog'` → boosts of your posts
  - `type: 'follow'` → new followers
  - `type: 'mention'` → mentions of you
  - `type: 'status'` → replies to your posts (filter by `in_reply_to_id`)

  Group by type, sort by recency.

  **Verify:** Beginning flow shows notifications. Categories populate correctly.

---

- [x] TASK-44: Populate Chorus from notifications

  **Complexity:** Medium
  **File:** `src/lib/chorus.ts`

  Replace `refreshChorusFromNotifications()`:
  1. Take the Mastodon notifications
  2. Extract unique actors (accounts who interacted)
  3. Map to `ChorusMember` objects (avatar, handle, interaction type)
  4. Progressive fill: as user navigates through Beginning, add members to chorus

  **Verify:** Chorus avatars appear as user progresses through Beginning. Hover shows profile info.

---

- [x] TASK-45: Wire Beginning flow with real notification data

  **Complexity:** Medium
  **File:** `src/hooks/useBeginning.ts`

  Update the Beginning sequence to:
  1. Fetch notifications on mount
  2. Group into categories (likes/boosts → unactionable, followers, replies, quotes, mentions)
  3. Skip empty categories
  4. Use the `seenAt` cursor to only show new notifications

  **Verify:** Full Beginning flow works — likes, boosts, followers, replies, mentions. J/K navigates. Empty categories skip.

---

- [x] TASK-46: Update unread notification badge

  **Complexity:** Low
  **File:** `src/hooks/useUnreadNotifications.ts`

  ```typescript
  GET /api/v1/notifications?limit=1&since_id=:lastSeenId
  ```

  If results come back, there are unread notifications. Update the badge.

  **Verify:** Badge shows when new notifications exist. Clears after Beginning flow.

---

## Phase 8: End Flow

---

- [x] TASK-47: Wire End screen grid

  **Complexity:** Low
  **File:** `src/components/end/EndScreenGrid.tsx`

  The End grid should work already since it's mostly UI. Verify:
  1. "Another Session" button restarts
  2. "Log Out" button logs out
  3. Stats display (posts seen, likes, boosts)
  4. Remove any Bluesky-specific buttons

  **Verify:** End grid displays. Buttons work.

---

- [x] TASK-48: Update Award Nomination for Mastodon

  **Complexity:** Medium
  **File:** `src/components/AwardNominationPanel.tsx`, `src/lib/actions.ts`

  The award nomination creates a post on the user's account. Update to use Mastodon API:
  ```typescript
  POST /api/v1/statuses
  { status: "I nominate @handle for a JKLB award for this post\n\n${quotedPostUrl}" }
  ```

  Remove the AT Proto nomination record writing (PDS-specific). Remove the claim reply.

  **Verify:** Award nomination creates a visible Mastodon post with the quoted URL.

---

## Phase 9: Threads & Profiles

---

- [x] TASK-49: Implement thread fetching

  **Complexity:** Low-Medium
  **File:** `src/lib/thread.ts`

  Mastodon's thread API is simpler than AT Proto:
  ```typescript
  GET /api/v1/statuses/:id/context
  → { ancestors: MastodonStatus[], descendants: MastodonStatus[] }
  ```

  Transform:
  1. `ancestors` = parent chain (root first), depth 0..N
  2. The target post = depth N+1
  3. `descendants` = replies (flat list, use `in_reply_to_id` to build tree and assign depths)

  **Verify:** T key shows thread context. Parent chain above, replies below.

---

- [x] TASK-50: Wire useThread hook

  **Complexity:** Low
  **File:** `src/hooks/useThread.ts`

  Connect to the new thread fetcher. Cache results.

  **Verify:** T key works. Thread view displays. Escape exits thread view.

---

- [x] TASK-51: Update ProfileHover for Mastodon profiles

  **Complexity:** Low
  **File:** `src/components/ProfileHover.tsx`

  Mastodon account data is embedded in every status, so we already have:
  - Display name, handle, avatar, bio (from `account.note` — needs HTML stripping)
  - Click opens native Mastodon profile URL

  Ensure the hover popup works correctly. Strip HTML from bio.

  **Verify:** Hovering avatars shows profile popup. Click opens Mastodon profile.

---

- [x] TASK-52: Update UserWidget for Mastodon

  **Complexity:** Low
  **File:** `src/components/UserWidget.tsx`

  Show the logged-in user's Mastodon profile info (avatar, handle, display name).

  **Verify:** User widget shows correct profile info when logged in.

---

★ **MILESTONE 4: Tier 3 — Full JKLB (localhost)** ★

---

## Phase 11: Polish & Deploy

Post-milestone fixes, deployment to forkiverse.jklb.social, and finishing touches.

---

- [x] TASK-FV-53: Award nomination — use Mastodon quote post

  **Complexity:** Low
  **Files:** `src/lib/actions.ts`, `src/components/AwardNominationPanel.tsx`

  Currently the award just appends a URL to the post text. The Forkiverse (Mastodon 4.5.7+)
  supports `quote_id` in the `POST /api/v1/statuses` body. Use that to create a proper
  quote post instead of a plain text link.

  1. Update `createAwardNominationPost()` to pass `quote_id: quotedPost.cid` in the status params
  2. Remove the URL-appended-to-text fallback (or keep as fallback for instances without quote support)
  3. Fix the `session!.accessToken` null crash — the `!` non-null assertion fails when session is null

  **Verify:** Award nomination creates a real quote post on theforkiverse.com with the quoted status rendered as an embed.

---

- [x] TASK-FV-54: Populate Like Chorus from notifications

  **Complexity:** Medium
  **Files:** `src/hooks/useFeed.ts`, `src/App.tsx`, `src/lib/chorus.ts`

  The chorus state management (`chorus.ts`) is fully implemented and wired to Mastodon notification
  types, but `populateChorusFromMastodonNotifications()` is never called. The chorus grid stays empty.

  1. During the Beginning flow (after notifications are fetched), call `populateChorusFromMastodonNotifications()` with the fetched notifications
  2. Wire the result into `setChorusState` so avatars appear in the top/right bar
  3. Verify FIFO eviction works when chorus exceeds max size

  **Verify:** After login, chorus avatars appear from users who liked/boosted/replied/followed you.

---

- [ ] BLOCKED: TASK-FV-55: Deploy to forkiverse.jklb.social — Needs Cloudflare Pages dashboard access, DNS CNAME setup, and wrangler deploy credentials. Cannot be done by Claude Code.

  **Complexity:** Medium
  **Files:** `wrangler.toml`, Cloudflare Pages dashboard, DNS

  1. Add CNAME record for `forkiverse.jklb.social` → Cloudflare Pages
  2. Add custom domain in CF Pages dashboard for the `jklb-forkiverse` project
  3. Verify `public/_redirects` has `/* /index.html 200` for SPA routing
  4. Run `npm run build && wrangler pages deploy dist --project-name=jklb-forkiverse`
  5. Test OAuth flow end-to-end on the live domain (redirect URI auto-registers per origin)
  6. Update `index.html` OpenGraph URL and `manifest.json` if needed

  **Verify:** Full login → browse → like → award flow works on forkiverse.jklb.social.

---

- [x] TASK-FV-56: Clean up dead code from removed features

  **Complexity:** Low
  **Files:** Various

  Remove code for features that were removed from the UI:
  1. Atmosphere Report component + hook (`AtmosphereReport.tsx`, `useAtmosphereReport.ts`) — button removed from End grid
  2. Background music hook (`useBackgroundMusic`) — settings UI removed
  3. Any remaining plyr.fm references
  4. Clean up unused atmosphere props threaded through App.tsx → AppLayout

  **Verify:** Build clean, no unused imports or dead code warnings.

---

- [ ] TASK-FV-57: Update login language for Mastodon

  **Complexity:** Trivial
  **Files:** `src/components/LoginModal.tsx`

  The login page still says "internet handle" (leftover from Bluesky). Fix the language:
  1. Change label to "Your Forkiverse handle"
  2. Update the helper text parenthetical so users know they don't need to type `@theforkiverse.com`
  3. Update placeholder text to match

  **Verify:** Login page language makes sense for Mastodon users. No mention of "internet handle."

---

## Data Model Mapping Summary

| Concept | AT Protocol (Bluesky) | Mastodon / ActivityPub |
|---------|----------------------|----------------------|
| Post | `app.bsky.feed.post` | Status (MastodonStatus) |
| Post ID | AT URI | Numeric string ID |
| Author ID | DID (`did:plc:xxx`) | Account ID (numeric string) |
| Username | handle (user.bsky.social) | `acct` (user@instance) |
| Text | Plain text + facets | **HTML** (needs parsing) |
| Images | Blob refs + aspect ratio | `media_attachments` array |
| Video | HLS playlist URL | Direct MP4 URL |
| Link preview | `app.bsky.embed.external` | `card` object |
| Quote | `app.bsky.embed.record` | `quote` field (full status) |
| Repost | `reason.repost` | `reblog` field (full status) |
| Reply | `replyParent.uri` | `in_reply_to_id` |
| Thread | `getPostThread()` | `GET /statuses/:id/context` |
| Timeline | `getTimeline()` (following) | `GET /timelines/public` or `/timelines/home` |
| Algo feed | Feed generators | N/A (chronological only) |
| Timestamp | Unix seconds | **ISO 8601** (no conversion!) |
| Auth | OAuth 2.0 + DPoP | OAuth 2.0 (standard) |
| Like | Like record | `POST /statuses/:id/favourite` |
| Boost | Repost record | `POST /statuses/:id/reblog` |
| Notifications | `listNotifications()` | `GET /api/v1/notifications` |

## Advantages over AT Proto

1. **No mention reconstruction** — mentions are inline in HTML
2. **No timestamp conversion** — ISO 8601 straight from API
3. **No separate profile fetching** — account data embedded in every status
4. **Link previews built-in** — `card` field ready to go
5. **Quotes are full objects** — no need to fetch separately
6. **Reblogs are full objects** — nested status, transform recursively
7. **CORS works** — no proxy needed
8. **Thread API is simple** — one endpoint returns ancestors + descendants
9. **Standard OAuth** — no DPoP complexity

## Challenges

1. **HTML content parsing** — the one big new thing
2. **No algorithmic feeds** — chronological only
3. **Remote users** — posts from many instances, various CDNs
4. **Missing headers** — many accounts have default `missing.png`
5. **Client secret** — OAuth may need a server-side component (thin worker)
