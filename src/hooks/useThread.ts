// useThread hook - React hook for thread view state management
// Encapsulates thread state, navigation, and enter/exit logic
// Uses Mastodon context API via fetchThreadContextCached

import { useState, useCallback } from 'react';
import type { Post } from '../types';
import { fetchThreadContextCached, clearThreadCacheEntry } from '../lib/thread';

/**
 * Parameters for the useThread hook
 */
export interface UseThreadParams {
  // Reserved for future options (e.g. cache TTL)
}

/**
 * Return type for the useThread hook
 */
export interface UseThreadReturn {
  // State
  isInThreadView: boolean;
  threadPosts: Post[];
  threadDepths: number[];
  threadIndex: number;
  originalPostIndex: number;

  // Actions
  enterThreadView: (post: Post) => Promise<void>;
  exitThreadView: () => void;
  navigateThread: (newIndex: number) => void;
  handleThreadNavigate: (direction: -1 | 1) => void;

  // For usePostActions (optimistic updates)
  setThreadPosts: React.Dispatch<React.SetStateAction<Post[]>>;
}

/**
 * Custom hook for managing thread view state and navigation
 */
export function useThread(_params?: UseThreadParams): UseThreadReturn {
  const [isInThreadView, setIsInThreadView] = useState(false);
  const [threadPosts, setThreadPosts] = useState<Post[]>([]);
  const [threadDepths, setThreadDepths] = useState<number[]>([]);
  const [threadIndex, setThreadIndex] = useState(0);
  const [originalPostIndex, setOriginalPostIndex] = useState(0);

  const exitThreadView = useCallback(() => {
    setIsInThreadView(false);
    setThreadPosts([]);
    setThreadDepths([]);
    setThreadIndex(0);
  }, []);

  const enterThreadView = useCallback(async (post: Post) => {
    // Clear stale cache so re-entering always fetches fresh replies
    clearThreadCacheEntry(post.uri);
    const thread = await fetchThreadContextCached(post);

    if (thread.length >= 1) {
      const posts = thread.map(tp => tp.post);
      const depths = thread.map(tp => tp.depth);
      setThreadPosts(posts);
      setThreadDepths(depths);

      const postIndex = posts.findIndex(p => p.uri === post.uri);

      setThreadIndex(postIndex >= 0 ? postIndex : 0);
      setOriginalPostIndex(postIndex >= 0 ? postIndex : 0);
      setIsInThreadView(true);
    }
  }, []);

  const navigateThread = useCallback((newIndex: number) => {
    if (newIndex >= 0 && newIndex < threadPosts.length) {
      setThreadIndex(newIndex);
    }
  }, [threadPosts.length]);

  const handleThreadNavigate = useCallback((direction: -1 | 1) => {
    const newIndex = threadIndex + direction;
    if (newIndex >= 0 && newIndex < threadPosts.length) {
      setThreadIndex(newIndex);
    }
  }, [threadIndex, threadPosts.length]);

  return {
    isInThreadView,
    threadPosts,
    threadDepths,
    threadIndex,
    originalPostIndex,
    enterThreadView,
    exitThreadView,
    navigateThread,
    handleThreadNavigate,
    setThreadPosts,
  };
}
