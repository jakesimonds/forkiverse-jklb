// useAuthorBanner hook - Returns the author's banner/cover image URL
// Banner data comes embedded in Mastodon status/notification responses,
// so no separate fetch is needed — just pass it through.

interface UseAuthorBannerParams {
  banner: string | undefined;
}

export function useAuthorBanner({ banner }: UseAuthorBannerParams): string | null {
  return banner ?? null;
}
