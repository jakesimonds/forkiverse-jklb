// useFeed hook - React hook for feed state management
// Encapsulates feed state and navigation
// Phase 0: Fetching removed. Empty feed stub. Live feed in Phase 5.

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
import fixtureData from '../lib/mastodon-fixtures.json';

/**
 * Parameters for the useFeed hook
 */
export interface UseFeedParams {
  isAuthenticated: boolean;
  isInitializing: boolean;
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
  isInitializing: _isInitializing,
  feedSettings: _feedSettings,
  chorusMemberDids: _chorusMemberDids,
  onChorusRefresh,
}: UseFeedParams): UseFeedReturn {
  // Feed state
  const [feedItems, setFeedItems] = useState<FeedItem[]>([]);
  const [currentItemIndex, setCurrentItemIndex] = useState(0);
  const [feedError, setFeedError] = useState<string | null>(null);

  // Auth state change: reset feed on logout
  const [prevIsAuthenticated, setPrevIsAuthenticated] = useState(isAuthenticated);

  useEffect(() => {
    if (prevIsAuthenticated && !isAuthenticated) {
      setFeedItems([]);
      setCurrentItemIndex(0);
      setFeedError(null);
      if (onChorusRefresh) {
        onChorusRefresh(createInitialChorusState());
      }
    }
    if (!prevIsAuthenticated && isAuthenticated) {
      setFeedItems([]);
      setCurrentItemIndex(0);
      setFeedError(null);
    }
    setPrevIsAuthenticated(isAuthenticated);
  }, [isAuthenticated, onChorusRefresh, prevIsAuthenticated]);

  // Load fixture data on mount (Phase 2: static data, replaced with live API in Phase 5)
  const hasLoadedFixtures = useRef(false);
  useEffect(() => {
    if (hasLoadedFixtures.current) return;
    hasLoadedFixtures.current = true;

    const statuses = fixtureData as MastodonStatus[];
    const posts = statuses.map(transformStatus);
    const feedItems = wrapPostsAsFeedItems(posts);
    const filtered = filterRepliesAndCollapseThreads(feedItems);
    setFeedItems(filtered);
  }, []);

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
    }
  }, [currentItemIndex, feedItems.length]);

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
    isLoading: false,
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
