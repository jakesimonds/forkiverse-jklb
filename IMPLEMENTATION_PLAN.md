# Forkiverse JKLB — Cover Photos

Updated: 2026-03-07

> Get cover photos / banners displaying in the Forkiverse build.
> The data is already flowing (`mastodon-transform.ts` sets `banner` from `account.header`),
> but `useAuthorBanner` is a Phase 0 stub that returns `null`.
>
> Reference account with a cover photo: https://theforkiverse.com/@Jazone
> Mastodon API field: `account.header` (URL string, `missing.png` pattern when absent)
> Agnostic spec: `russAbbot/specs/core/jklb-spec.md` §6, `adapter.ts` `bannerUrl` field

---

## What already works

- `mastodon-types.ts` — `MastodonAccount.header` and `header_static` defined
- `mastodon-transform.ts` — `transformAccount()` maps `header` → `banner`, filters `missing.png`
- `types/index.ts` — `PostAuthor.banner?: string` exists
- `AppLayout.tsx` — cover photo rendering code is wired up (opacity, z-index, `c` key toggle)
- `App.tsx` — calls `useAuthorBanner({ authorDid })` and passes result to layout

## What's broken

- `useAuthorBanner` returns `null` always (Phase 0 stub)
- The hook takes `authorDid` and tries to fetch separately — but banner is already on each post's `author.banner`
- No test coverage for cover photos

---

## TASK-01: Wire useAuthorBanner to read banner from current post

**What:** Replace the stub with a hook that reads `banner` from the post author data already in memory. The Mastodon status response includes `account.header` on every post, so `currentPost.author.banner` already has the URL after transform. No extra API call needed.

**Where:**
- `src/hooks/useAuthorBanner.ts` — rewrite to accept post author data (or the banner string directly) instead of fetching by DID
- `src/App.tsx` ~line 192 — update callsite to pass `currentPost?.author.banner` instead of `authorDid`

**Accept:** Cover photo appears behind PostCard for Jazone's posts. No cover photo for users without one.

- [x] TASK-01

---

## TASK-02: Wire Beginning flow banner from notification author

**What:** The Beginning flow (new followers, quotes, replies, mentions) also shows a cover photo. Same fix — read banner from notification actor data instead of fetching.

**Where:**
- `src/App.tsx` ~line 194-204 — `beginningAuthorDid` logic, update to pull banner from the notification item's author
- May need to check that notification transform includes banner on the actor

**Accept:** Cover photos show during Beginning flow for notification authors who have one.

- [x] TASK-02

---

## TASK-03: Add fixture/test data — account with cover photo

**What:** Add Jazone's account data to test fixtures so Playwright tests can verify cover photo rendering without live API calls.

**Where:**
- `e2e/helpers/` or a new `e2e/fixtures/` — save Jazone's status JSON (includes `account.header`)
- Include at least one account WITH a header and one WITHOUT

**Data source:** `curl https://theforkiverse.com/api/v1/accounts/lookup?acct=Jazone` and grab a status from their timeline

- [x] TASK-03

---

## TASK-04: Playwright test — cover photo displays correctly

**What:** Write a Playwright spec that verifies:
1. Post from user WITH cover photo → banner image visible behind PostCard
2. Post from user WITHOUT cover photo → no banner element / no broken image
3. `c` key toggles cover photo z-index (in front / behind)

**Where:** `e2e/cover-photo.spec.ts`

**Depends on:** TASK-01, TASK-03

- [x] TASK-04

---

## TASK-05: Update agnostic spec if needed

**What:** Review `russAbbot/specs/core/jklb-spec.md` cover photo sections and `adapter.ts` `bannerUrl` field. Note any differences between how Mastodon delivers banners (embedded in every status) vs. Bluesky (separate profile fetch). Document the divergence if it exists.

**Where:** `russAbbot/specs/core/jklb-spec.md` — add implementation note if needed

**Result:** No spec changes needed. The adapter pattern already abstracts the delivery mechanism:
- `JKLBAuthor.bannerUrl: string | null` works regardless of whether the banner comes embedded in every status (Mastodon's `account.header`) or from a separate profile fetch (Bluesky).
- The "Null if not available or default/missing" comment already covers Mastodon's `missing.png` sentinel.
- The `coverPhotos` capability flag is network-agnostic.
- `russAbbot/` is read-only per build prompt, but no changes were needed anyway.

- [x] TASK-05
