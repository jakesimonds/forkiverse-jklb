// useAuthorBanner hook - Fetches and caches author banner/cover images
// Phase 0: AT Proto removed. Returns null (no-op).
// Real Mastodon implementation: banner comes embedded in account data (Phase 2).

interface UseAuthorBannerParams {
  authorDid: string | undefined;
}

export function useAuthorBanner({ authorDid: _authorDid }: UseAuthorBannerParams): string | null {
  // Phase 0 stub: banners will come from Mastodon account data
  // embedded in each status — no separate fetch needed
  return null;
}
