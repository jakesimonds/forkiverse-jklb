// Hook for available feed options
// Phase 0: AT Proto feed generators removed. Returns empty array.
// Phase 5 (TASK-36) will add Mastodon feed options (Local, Federated, Home).

export interface ResolvedFeed {
  uri: string;
  displayName: string;
  description?: string;
}

export interface UseAvailableFeedsParams {
  isAuthenticated: boolean;
}

export function useAvailableFeeds({
  isAuthenticated: _isAuthenticated,
}: UseAvailableFeedsParams): ResolvedFeed[] {
  // Phase 0 stub: no feeds available yet
  return [];
}
