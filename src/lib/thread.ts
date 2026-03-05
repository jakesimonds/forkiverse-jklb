// Thread detection and fetching utilities
// Used for Cover Flow and Scroll thread viewer features
// Phase 0: AT Proto fetch removed. Stubs return empty arrays. Real fetch added in Phase 9.

import type { Post, ThreadPost } from '../types';

/**
 * Check if a post is part of a thread
 * A post is considered part of a thread if:
 * - It has a parent (it's a reply in a thread)
 * - We need to check if the parent chain exists
 *
 * @param post - The post to check
 * @returns true if the post is part of a thread
 */
export function isThreadPost(post: Post): boolean {
  // If the post has a reply parent, it's definitely part of a thread
  return post.replyParent !== undefined;
}

/**
 * Cache for thread context to avoid refetching
 * Key: post URI, Value: array of ThreadPosts
 */
const threadCache = new Map<string, ThreadPost[]>();

/**
 * Fetch the full thread context for a post
 * Phase 0 stub: returns just the post itself at depth 0.
 * Real Mastodon implementation added in Phase 9 (TASK-49).
 */
export async function fetchThreadContext(
  _post: Post
): Promise<ThreadPost[]> {
  return [{ post: _post, depth: 0 }];
}

/**
 * Fetch thread context with caching
 * Phase 0 stub: returns just the post itself at depth 0.
 */
export async function fetchThreadContextCached(
  _post: Post
): Promise<ThreadPost[]> {
  const cached = threadCache.get(_post.uri);
  if (cached) {
    return cached;
  }

  const threadPosts = await fetchThreadContext(_post);
  threadCache.set(_post.uri, threadPosts);

  return threadPosts;
}
