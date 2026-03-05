// Feed state management utilities
// Manages posts array, cursors, loading state, and deduplication
// Phase 0: AT Proto fetching removed. Mastodon fetching added in Phase 5.

import type {
  Post,
  FeedState,
} from '../types';

/**
 * Creates an initial empty feed state
 */
export function createInitialFeedState(): FeedState {
  return {
    posts: [],
    cursors: {},
    isLoading: false,
    error: undefined,
    seenUris: new Set<string>(),
  };
}

/**
 * Creates a loading state (preserves posts but sets isLoading flag)
 */
export function setFeedLoading(state: FeedState, isLoading: boolean): FeedState {
  return {
    ...state,
    isLoading,
    error: isLoading ? undefined : state.error,
  };
}

/**
 * Sets an error on the feed state
 */
export function setFeedError(state: FeedState, error: string): FeedState {
  return {
    ...state,
    isLoading: false,
    error,
  };
}

/**
 * Clears the error from feed state
 */
export function clearFeedError(state: FeedState): FeedState {
  return {
    ...state,
    error: undefined,
  };
}

/**
 * Adds posts to the feed, deduplicating by URI
 * Returns new state (immutable)
 *
 * @param state - Current feed state
 * @param newPosts - Posts to add
 * @param maxPosts - Maximum total posts to keep (from settings)
 */
export function addPostsToFeed(
  state: FeedState,
  newPosts: Post[],
  maxPosts: number = 50
): FeedState {
  // Filter out posts we've already seen
  const uniqueNewPosts = newPosts.filter(post => !state.seenUris.has(post.uri));

  if (uniqueNewPosts.length === 0) {
    return state;
  }

  // Add new URIs to the seen set
  const newSeenUris = new Set(state.seenUris);
  uniqueNewPosts.forEach(post => newSeenUris.add(post.uri));

  // Combine posts, respecting max limit
  const combinedPosts = [...state.posts, ...uniqueNewPosts];
  const finalPosts = combinedPosts.slice(0, maxPosts);

  return {
    ...state,
    posts: finalPosts,
    seenUris: newSeenUris,
  };
}

/**
 * Prepends posts to the feed (for refresh/new posts at top)
 * Deduplicates by URI
 * Returns new state (immutable)
 */
export function prependPostsToFeed(
  state: FeedState,
  newPosts: Post[],
  maxPosts: number = 50
): FeedState {
  // Filter out posts we've already seen
  const uniqueNewPosts = newPosts.filter(post => !state.seenUris.has(post.uri));

  if (uniqueNewPosts.length === 0) {
    return state;
  }

  // Add new URIs to the seen set
  const newSeenUris = new Set(state.seenUris);
  uniqueNewPosts.forEach(post => newSeenUris.add(post.uri));

  // Prepend new posts, respecting max limit
  const combinedPosts = [...uniqueNewPosts, ...state.posts];
  const finalPosts = combinedPosts.slice(0, maxPosts);

  return {
    ...state,
    posts: finalPosts,
    seenUris: newSeenUris,
  };
}

/**
 * Updates the chronological cursor
 */
export function setChronoCursor(state: FeedState, cursor: string | undefined): FeedState {
  return {
    ...state,
    cursors: {
      ...state.cursors,
      chrono: cursor,
    },
  };
}

/**
 * Updates the algorithmic feed cursor
 */
export function setAlgoCursor(state: FeedState, cursor: string | undefined): FeedState {
  return {
    ...state,
    cursors: {
      ...state.cursors,
      algo: cursor,
    },
  };
}

/**
 * Clears all cursors (for full refresh)
 */
export function clearCursors(state: FeedState): FeedState {
  return {
    ...state,
    cursors: {},
  };
}

/**
 * Resets the feed to initial empty state
 * Used when settings change or user logs out
 */
export function resetFeed(): FeedState {
  return createInitialFeedState();
}

/**
 * Clears posts but keeps cursors and other state
 * Used for soft refresh
 */
export function clearPosts(state: FeedState): FeedState {
  return {
    ...state,
    posts: [],
    seenUris: new Set<string>(),
  };
}

/**
 * Updates a single post in the feed (e.g., after like/repost)
 * Returns new state (immutable)
 */
export function updatePostInFeed(
  state: FeedState,
  uri: string,
  updates: Partial<Post>
): FeedState {
  const postIndex = state.posts.findIndex(post => post.uri === uri);

  if (postIndex === -1) {
    return state;
  }

  const newPosts = [...state.posts];
  newPosts[postIndex] = {
    ...newPosts[postIndex],
    ...updates,
  };

  return {
    ...state,
    posts: newPosts,
  };
}

/**
 * Removes a post from the feed
 * Returns new state (immutable)
 */
export function removePostFromFeed(state: FeedState, uri: string): FeedState {
  const newPosts = state.posts.filter(post => post.uri !== uri);

  if (newPosts.length === state.posts.length) {
    return state;
  }

  // Note: We keep the URI in seenUris to prevent it from appearing again
  return {
    ...state,
    posts: newPosts,
  };
}

/**
 * Gets the count of posts currently in the feed
 */
export function getPostCount(state: FeedState): number {
  return state.posts.length;
}

/**
 * Checks if the feed is empty
 */
export function isFeedEmpty(state: FeedState): boolean {
  return state.posts.length === 0;
}

/**
 * Checks if the feed is loading
 */
export function isFeedLoading(state: FeedState): boolean {
  return state.isLoading;
}

/**
 * Checks if the feed has an error
 */
export function hasFeedError(state: FeedState): boolean {
  return state.error !== undefined;
}

/**
 * Gets posts for display (limited to first N for the viewport)
 * The 6-slot grid displays 6 posts at a time
 */
export function getDisplayPosts(state: FeedState, count: number = 6): Post[] {
  return state.posts.slice(0, count);
}

/**
 * Checks if a post URI has been seen (for deduplication)
 */
export function isPostSeen(state: FeedState, uri: string): boolean {
  return state.seenUris.has(uri);
}

/**
 * Gets the number of unique posts seen (includes removed posts)
 */
export function getSeenCount(state: FeedState): number {
  return state.seenUris.size;
}

// ============================================================================
// Deduplication Utilities
// ============================================================================

/**
 * Deduplication result with combined posts and tracking set
 */
export interface DeduplicationResult {
  posts: Post[];
  seenUris: Set<string>;
}

/**
 * Deduplicate an array of posts by URI
 * Returns only unique posts, preserving order (first occurrence wins)
 *
 * @param posts - Array of posts to deduplicate
 * @returns Array with duplicates removed
 */
export function deduplicatePosts(posts: Post[]): Post[] {
  const seen = new Set<string>();
  const uniquePosts: Post[] = [];

  for (const post of posts) {
    if (!seen.has(post.uri)) {
      seen.add(post.uri);
      uniquePosts.push(post);
    }
  }

  return uniquePosts;
}

/**
 * Combine multiple post arrays into one, deduplicating by URI
 * Posts from earlier arrays take precedence (first occurrence wins)
 *
 * @param postArrays - Arrays of posts to combine (in order of priority)
 * @param existingSeenUris - Optional Set of URIs already seen (for incremental deduplication)
 * @param maxPosts - Optional maximum number of posts to return
 * @returns DeduplicationResult with combined unique posts and updated seen set
 */
export function combineAndDeduplicatePosts(
  postArrays: Post[][],
  existingSeenUris?: Set<string>,
  maxPosts?: number
): DeduplicationResult {
  const seen = new Set<string>(existingSeenUris);
  const uniquePosts: Post[] = [];

  for (const posts of postArrays) {
    for (const post of posts) {
      if (!seen.has(post.uri)) {
        seen.add(post.uri);
        uniquePosts.push(post);

        // Stop if we've reached the max
        if (maxPosts !== undefined && uniquePosts.length >= maxPosts) {
          return { posts: uniquePosts, seenUris: seen };
        }
      }
    }
  }

  return { posts: uniquePosts, seenUris: seen };
}

// ============================================================================
// FeedItem Utilities - Unified Feed
// ============================================================================

import type { FeedItem, PostFeedItem } from '../types';
import { isPostFeedItem } from '../types';

/**
 * Wrap a Post in a PostFeedItem for the unified feed
 */
export function wrapPostAsFeedItem(post: Post): PostFeedItem {
  return {
    type: 'post',
    uri: post.uri,
    indexedAt: post.indexedAt,
    post,
  };
}

/**
 * Wrap multiple Posts as FeedItems
 */
export function wrapPostsAsFeedItems(posts: Post[]): PostFeedItem[] {
  return posts.map(wrapPostAsFeedItem);
}

/**
 * Result from combining feed items
 */
export interface FeedItemDeduplicationResult {
  items: FeedItem[];
  seenUris: Set<string>;
}

/**
 * Combine multiple FeedItem arrays into one, deduplicating by URI
 * Items from earlier arrays take precedence (first occurrence wins)
 *
 * @param itemArrays - Arrays of FeedItems to combine (in order of priority)
 * @param existingSeenUris - Optional Set of URIs already seen
 * @param maxItems - Optional maximum number of items to return
 */
export function combineAndDeduplicateFeedItems(
  itemArrays: FeedItem[][],
  existingSeenUris?: Set<string>,
  maxItems?: number
): FeedItemDeduplicationResult {
  const seen = new Set<string>(existingSeenUris);
  const uniqueItems: FeedItem[] = [];

  for (const items of itemArrays) {
    for (const item of items) {
      if (!seen.has(item.uri)) {
        seen.add(item.uri);
        uniqueItems.push(item);

        if (maxItems !== undefined && uniqueItems.length >= maxItems) {
          return { items: uniqueItems, seenUris: seen };
        }
      }
    }
  }

  return { items: uniqueItems, seenUris: seen };
}

// ============================================================================
// Reply Filtering & Self-Thread Collapsing
// ============================================================================

/**
 * Filter reply posts from the feed and collapse self-reply threads.
 *
 * Rules:
 * - Remove any post that is a reply to someone else (replyParent.author.did !== post.author.did)
 * - Keep self-reply threads (author replying to themselves) but collapse them to one feed item
 * - The root post of a self-thread is kept; all other posts in the chain are removed
 * - If the root isn't in the feed, keep the first encountered post from that thread
 * - Each collapsed thread counts as 1 toward postsViewed
 * - Non-post feed items are always kept
 */
export function filterRepliesAndCollapseThreads(items: FeedItem[]): FeedItem[] {
  return items.filter(item => {
    // Always keep non-post items
    if (!isPostFeedItem(item)) return true;
    // Hard rule: if it's a reply to anything, drop it
    if (item.post.replyParent) return false;
    // Also check the raw record — belt and suspenders
    const record = item.post as { record?: { reply?: unknown } };
    if (record.record?.reply) return false;
    return true;
  });
}

// ============================================================================
// Replies Cache (protocol-agnostic)
// ============================================================================

/**
 * Cache for replies to avoid refetching on k navigation
 * Key: post URI, Value: array of reply Posts
 */
const repliesCache = new Map<string, Post[]>();

/**
 * Clear the replies cache (e.g., on logout or refresh)
 */
export function clearRepliesCache(): void {
  repliesCache.clear();
}

/**
 * Get cached replies for a post URI
 */
export function getCachedReplies(postUri: string): Post[] | undefined {
  return repliesCache.get(postUri);
}

/**
 * Set cached replies for a post URI
 */
export function setCachedReplies(postUri: string, replies: Post[]): void {
  repliesCache.set(postUri, replies);
}

// ============================================================================
// Fetch Result Types (used by hooks, populated in Phase 5)
// ============================================================================

export interface FetchChronoResult {
  posts: Post[];
  cursor: string | undefined;
}

export interface FetchAlgoResult {
  posts: Post[];
  cursor: string | undefined;
}
