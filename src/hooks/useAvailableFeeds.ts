// Hook for available Mastodon feed options
// Returns Local + Federated always, Home when authenticated.

export type MastodonFeedType = 'local' | 'federated' | 'home';

export interface ResolvedFeed {
  uri: MastodonFeedType;
  displayName: string;
  description?: string;
}

const PUBLIC_FEEDS: ResolvedFeed[] = [
  { uri: 'local', displayName: 'Local', description: 'Posts from The Forkiverse' },
  { uri: 'federated', displayName: 'Federated', description: 'Posts from all connected instances' },
];

const HOME_FEED: ResolvedFeed = {
  uri: 'home',
  displayName: 'Home',
  description: 'Posts from people you follow',
};

export interface UseAvailableFeedsParams {
  isAuthenticated: boolean;
}

export function useAvailableFeeds({
  isAuthenticated,
}: UseAvailableFeedsParams): ResolvedFeed[] {
  if (isAuthenticated) {
    return [HOME_FEED, ...PUBLIC_FEEDS];
  }
  return PUBLIC_FEEDS;
}
