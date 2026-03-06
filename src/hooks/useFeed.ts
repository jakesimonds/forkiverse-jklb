// useFeed hook - React hook for feed state management
// Encapsulates feed state and navigation
// Phase 5: Live Mastodon API feed with fixture fallback.

import { useState, useCallback, useEffect, useRef } from 'react';
import type { Post, FeedItem, FeedSettings } from '../types';
import { isPostFeedItem } from '../types';
import { trackPostViewed, untrackPostViewed } from '../lib/session';
import {
  createInitialChorusState,
  type ChorusState,
} from '../lib/chorus';
import { transformStatus } from '../lib/mastodon-transform';
import { wrapPostsAsFeedItems, filterRepliesAndCollapseThreads } from '../lib/feed';
import type { MastodonStatus } from '../lib/mastodon-types';
import { fetchPublicTimeline, fetchHomeTimeline } from '../lib/mastodon-client';
import fixtureData from '../lib/mastodon-fixtures.json';

/**
 * Parameters for the useFeed hook
 */
export interface UseFeedParams {
  isAuthenticated: boolean;
  isInitializing: boolean;
  accessToken?: string | null;
  feedSettings: FeedSettings;
  chorusMemberDids: string[];
  onChorusRefresh?: (state: ChorusState) => void;
}

/**
 * Return type for the useFeed hook
 */
export interface UseFeedReturn {
  // State
  feedItems: FeedItem[];
  currentItemIndex: number;
  isLoading: boolean;
  error: string | null;

  // Derived
  currentItem: FeedItem | null;
  currentPost: Post | null;

  // Navigation (raw - App.tsx wraps with thread logic)
  goToNextPost: () => void;
  goToPreviousPost: () => void;
  navigateToIndex: (index: number) => void;

  // Actions
  setFeedItems: React.Dispatch<React.SetStateAction<FeedItem[]>>;
  setCurrentItemIndex: React.Dispatch<React.SetStateAction<number>>;
  insertFeedItem: (item: FeedItem, afterIndex: number) => void;
}

/**
 * Custom hook for managing feed state and navigation
 *
 * Phase 0: Feed fetching removed. Sets empty feed on mount.
 * Phase 5 (TASK-34) will wire in live Mastodon API calls.
 */
export function useFeed({
  isAuthenticated,
  isInitializing,
  accessToken,
  feedSettings,
  chorusMemberDids: _chorusMemberDids,
  onChorusRefresh,
}: UseFeedParams): UseFeedReturn {
  // Feed state
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [currentItemIndex, setCurrentItemIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Auth state change: reset feed on logout
  const [prevIsAuthenticated, setPrevIsAuthenticated] = useState(isAuthenticated);

  // Fetch live feed from Mastodon API, with fixture fallback
  const hasFetched = useRef(false);
  const isLoadingMore = useRef(false);
  const [usingFixtures, setUsingFixtures] = useState(false);

  useEffect(() => {
    if (prevIsAuthenticated && !isAuthenticated) {
      setFeedItems([]);
      setCurrentItemIndex(0);
      setFeedError(null);
      hasFetched.current = false; // Re-fetch on logout (will get public timeline)
      if (onChorusRefresh) {
        onChorusRefresh(createInitialChorusState());
      }
    }
    if (!prevIsAuthenticated && isAuthenticated) {
      setFeedItems([]);
      setCurrentItemIndex(0);
      setFeedError(null);
      hasFetched.current = false; // Re-fetch on login (will get home timeline)
    }
    setPrevIsAuthenticated(isAuthenticated);
  }, [isAuthenticated, onChorusRefresh, prevIsAuthenticated]);
  // Determine the selected feed type (default to 'local')
  const selectedFeed = feedSettings.algoFeed ?? 'local';

  // Helper: fetch statuses based on selected feed type
  function fetchForFeed(
    feed: string,
    params: { limit: number; max_id?: string },
  ): Promise<MastodonStatus[]> {
    if (feed === 'home' && isAuthenticated && accessToken) {
      return fetchHomeTimeline(accessToken, params);
    }
    if (feed === 'federated') {
      return fetchPublicTimeline({ local: false, limit: params.limit, max_id: params.max_id });
    }
    // Default: local
    return fetchPublicTimeline({ local: true, limit: params.limit, max_id: params.max_id });
  }

  // Re-fetch when feed type changes
  const prevFeedType = useRef(selectedFeed);
  useEffect(() => {
    if (prevFeedType.current !== selectedFeed) {
      prevFeedType.current = selectedFeed;
      hasFetched.current = false;
      setFeedItems([]);
      setCurrentItemIndex(0);
      setFeedError(null);
      setUsingFixtures(false);
    }
  }, [selectedFeed]);

  useEffect(() => {
    // Wait for auth initialization to complete before fetching
    if (isInitializing) return;
    if (hasFetched.current) return;
    hasFetched.current = true;

    let cancelled = false;

    async function loadFeed() {
      setIsLoading(true);
      setFeedError(null);

      try {
        const limit = selectedFeed === 'home' ? 100 : 40;
        const statuses = await fetchForFeed(selectedFeed, { limit });

        if (cancelled) return;

        const posts = statuses.map(transformStatus);
        const items = wrapPostsAsFeedItems(posts);
        const filtered = filterRepliesAndCollapseThreads(items);
        setFeedItems(filtered);
      } catch (err) {
        if (cancelled) return;
        console.warn('Live feed fetch failed, falling back to fixtures:', err);

        // Fall back to fixture data
        const statuses = fixtureData as MastodonStatus[];
        const posts = statuses.map(transformStatus);
        const items = wrapPostsAsFeedItems(posts);
        const filtered = filterRepliesAndCollapseThreads(items);
        setFeedItems(filtered);
        setFeedError('Using cached data — live feed unavailable');
        setUsingFixtures(true);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadFeed();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitializing, isAuthenticated, accessToken, selectedFeed]);

  // Load more posts (pagination via max_id)
  const loadMore = useCallback(async () => {
    if (isLoadingMore.current || usingFixtures) return;
    if (feedItems.length === 0) return;

    // Find the last post's Mastodon ID for max_id pagination
    const lastItem = feedItems[feedItems.length - 1];
    const lastPostId = lastItem.type === 'post' ? lastItem.post.cid : null;
    if (!lastPostId) return;

    isLoadingMore.current = true;
    try {
      const statuses = await fetchForFeed(selectedFeed, { limit: 40, max_id: lastPostId });

      if (statuses.length === 0) return;

      const posts = statuses.map(transformStatus);
      const newItems = wrapPostsAsFeedItems(posts);
      const filtered = filterRepliesAndCollapseThreads(newItems);

      // Dedup: only append items whose post URI isn't already in the feed
      setFeedItems(prev => {
        const existingUris = new Set(
          prev.filter(isPostFeedItem).map(i => i.post.uri)
        );
        const deduped = filtered.filter(
          i => !isPostFeedItem(i) || !existingUris.has(i.post.uri)
        );
        return [...prev, ...deduped];
      });
    } catch (err) {
      console.warn('Failed to load more posts:', err);
    } finally {
      isLoadingMore.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedItems, isAuthenticated, accessToken, usingFixtures, selectedFeed]);

  // Derived state
  const currentItem = feedItems[currentItemIndex] ?? null;
  const currentPost = currentItem && isPostFeedItem(currentItem) ? currentItem.post : null;

  // =========================================================================
  // Navigation Callbacks (raw - caller wraps with thread view logic)
  // =========================================================================

  const goToNextPost = useCallback(() => {
    if (currentItemIndex < feedItems.length - 1) {
      trackPostViewed();
      setCurrentItemIndex(currentItemIndex + 1);

      // Trigger pagination when within 5 posts of the end
      if (currentItemIndex >= feedItems.length - 6) {
        loadMore();
      }
    }
  }, [currentItemIndex, feedItems.length, loadMore]);

  const goToPreviousPost = useCallback(() => {
    if (currentItemIndex > 0) {
      untrackPostViewed();
      setCurrentItemIndex(currentItemIndex - 1);
    }
  }, [currentItemIndex]);

  const navigateToIndex = useCallback((index: number) => {
    if (index >= 0 && index < feedItems.length) {
      trackPostViewed();
      setCurrentItemIndex(index);
    }
  }, [feedItems.length]);

  const insertFeedItem = useCallback((item: FeedItem, afterIndex: number) => {
    setFeedItems((prevItems) => {
      const newItems = [...prevItems];
      newItems.splice(afterIndex + 1, 0, item);
      return newItems;
    });
  }, []);

  return {
    // State
    feedItems,
    currentItemIndex,
    isLoading,
    error: feedError,

    // Derived
    currentItem,
    currentPost,

    // Navigation
    goToNextPost,
    goToPreviousPost,
    navigateToIndex,

    // Actions
    setFeedItems,
    setCurrentItemIndex,
    insertFeedItem,
  };
}
