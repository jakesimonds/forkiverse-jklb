// Thread detection and fetching utilities
// Used for Cover Flow and Scroll thread viewer features

import type { Post, ThreadPost } from '../types';
import { fetchStatusContext, fetchStatus } from './mastodon-client';
import { transformStatus } from './mastodon-transform';
import type { MastodonStatus } from './mastodon-types';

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
 * Extract the Mastodon status ID from a post URI.
 * Internal URIs use the format "mastodon:{statusId}".
 */
function extractStatusId(post: Post): string {
  return post.cid;
}

/**
 * Build a depth-annotated list of descendants from a flat list of statuses.
 * Mastodon returns descendants as a flat list — we use in_reply_to_id to
 * reconstruct the tree and assign depth values relative to the target post.
 */
function buildDescendantTree(
  descendants: MastodonStatus[],
  targetId: string,
  baseDepth: number,
): ThreadPost[] {
  // Map each status id to its depth
  const depthMap = new Map<string, number>();
  depthMap.set(targetId, baseDepth);

  const result: ThreadPost[] = [];

  // Descendants are returned in chronological order — process in order
  // so parents are always processed before their children
  for (const status of descendants) {
    const parentId = status.in_reply_to_id;
    const parentDepth = parentId ? depthMap.get(parentId) : undefined;
    const depth = parentDepth !== undefined ? parentDepth + 1 : baseDepth + 1;
    depthMap.set(status.id, depth);
    result.push({ post: transformStatus(status), depth });
  }

  return result;
}

/**
 * Fetch the full thread context for a post using the Mastodon API.
 * Returns ancestors (parent chain), the target post, and descendants (replies)
 * as a flat list with depth annotations for indentation.
 */
export async function fetchThreadContext(post: Post): Promise<ThreadPost[]> {
  const statusId = extractStatusId(post);

  try {
    // Fetch thread context and the target status in parallel
    const [context, targetStatus] = await Promise.all([
      fetchStatusContext(statusId),
      fetchStatus(statusId),
    ]);

    const thread: ThreadPost[] = [];

    // Ancestors: parent chain from root to immediate parent
    // Mastodon returns ancestors in chronological order (root first)
    for (let i = 0; i < context.ancestors.length; i++) {
      thread.push({
        post: transformStatus(context.ancestors[i]),
        depth: i,
      });
    }

    // The target post sits right after the ancestors
    const targetDepth = context.ancestors.length;
    thread.push({
      post: transformStatus(targetStatus),
      depth: targetDepth,
    });

    // Descendants: build tree from flat list using in_reply_to_id
    const descendantPosts = buildDescendantTree(
      context.descendants,
      statusId,
      targetDepth,
    );
    thread.push(...descendantPosts);

    return thread;
  } catch {
    // On error, return just the post itself at depth 0
    return [{ post, depth: 0 }];
  }
}

/**
 * Clear a single entry from the thread cache.
 * Useful when re-entering a thread to get fresh replies.
 */
export function clearThreadCacheEntry(uri: string): void {
  threadCache.delete(uri);
}

/**
 * Fetch thread context with caching
 */
export async function fetchThreadContextCached(
  post: Post
): Promise<ThreadPost[]> {
  const cached = threadCache.get(post.uri);
  if (cached) {
    return cached;
  }

  const threadPosts = await fetchThreadContext(post);
  threadCache.set(post.uri, threadPosts);

  return threadPosts;
}
