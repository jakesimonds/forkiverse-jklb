/**
 * BeginningPostCard - Thin wrapper that displays a post from a BeginningNotification.
 *
 * Used for quote posts and replies in the Beginning flow.
 * Registers l/b action handlers via setBeginningActions for centralized keybinding routing.
 * Navigation (j/k) is handled by useKeybindings in App.tsx.
 *
 * Phase 0: Post fetching stubbed out. Real Mastodon fetching added in Phase 7.
 */

import { useState, useEffect, useCallback } from 'react';
import type { BeginningNotification } from '../../hooks/useBeginning';
import type { Post } from '../../types';
import { toggleLike, toggleRepost, toggleFollow } from '../../lib/actions';
import { PostCard } from '../PostCard';
import { getPhaseBackground } from '../../lib/themeConfig';

interface BeginningPostCardProps {
  notification: BeginningNotification;
  /** Index within the list (for display like "2 of 5") */
  index: number;
  total: number;
  /** Label for the section header (e.g., "quote post", "reply") */
  sectionLabel: string;
  /** Accent color for outline and header (e.g., var(--memphis-yellow)) */
  accentColor: string;
  /** Access token for authenticated actions */
  accessToken?: string;
  /** Register action handlers with parent for centralized keybinding routing */
  setBeginningActions?: (actions: {
    like?: () => void;
    boost?: () => void;
    follow?: () => void;
    viewOnNative?: () => void;
    reply?: () => void;
  } | null) => void;
  /** Reply handler — opens composer with the given post */
  onReplyToPost?: (post: Post) => void;
}

export function BeginningPostCard({
  notification,
  index,
  total,
  sectionLabel,
  accentColor,
  accessToken,
  setBeginningActions,
  onReplyToPost,
}: BeginningPostCardProps) {
  const [post, setPost] = useState<Post | null>(null);
  const [_parentPost, _setParentPost] = useState<Post | null>(null);
  const [isLoading, _setIsLoading] = useState(false);
  const [error, _setError] = useState<string | null>(
    notification.uri ? 'Post fetching not yet implemented' : 'No post URI available'
  );

  // Like action (l key) — no-op in read-only mode
  const handleLike = useCallback(async () => {
    if (!post) return;
    const prevPost = post;
    setPost(p => p ? { ...p, isLiked: !p.isLiked, likeUri: p.isLiked ? undefined : 'pending' } : p);
    const result = await toggleLike(accessToken!, post);
    if (result.success) {
      setPost(p => p ? { ...p, isLiked: result.isLiked, likeUri: result.likeUri } : p);
    } else {
      setPost(prevPost);
    }
  }, [post]);

  // Boost action (b key) — no-op in read-only mode
  const handleBoost = useCallback(async () => {
    if (!post) return;
    const prevPost = post;
    setPost(p => p ? { ...p, isReposted: !p.isReposted, repostUri: p.isReposted ? undefined : 'pending' } : p);
    const result = await toggleRepost(accessToken!, post);
    if (result.success) {
      setPost(p => p ? { ...p, isReposted: result.isReposted, repostUri: result.repostUri } : p);
    } else {
      setPost(prevPost);
    }
  }, [post]);

  // Follow action (f key) — no-op in read-only mode
  const handleFollow = useCallback(async () => {
    if (!post) return;
    const prevPost = post;
    const wasFollowing = post.author.isFollowing;
    setPost(p => p ? { ...p, author: { ...p.author, isFollowing: !wasFollowing } } : p);
    const result = await toggleFollow(accessToken!, post.author.did, wasFollowing ? post.author.followUri : undefined);
    if (result.success) {
      setPost(p => p ? { ...p, author: { ...p.author, isFollowing: result.isFollowing, followUri: result.followUri } } : p);
    } else {
      setPost(prevPost);
    }
  }, [post]);

  // View on native instance action (v key) — stubbed for now
  const handleViewOnNative = useCallback(() => {
    // Will use post.url from Mastodon status in Phase 7
  }, []);

  // Reply action (r key)
  const handleReply = useCallback(() => {
    if (!post || !onReplyToPost) return;
    onReplyToPost(post);
  }, [post, onReplyToPost]);

  // Register action handlers with parent for centralized keybinding routing
  useEffect(() => {
    setBeginningActions?.({ like: handleLike, boost: handleBoost, follow: handleFollow, viewOnNative: handleViewOnNative, reply: handleReply });
    return () => setBeginningActions?.(null);
  }, [handleLike, handleBoost, handleFollow, handleViewOnNative, handleReply, setBeginningActions]);

  if (isLoading) {
    return (
      <div className="relative flex flex-col h-full w-full overflow-hidden">
        <div className="text-center pt-6 pb-2 relative z-10">
          <span className="text-sm text-[var(--memphis-text-muted)]">
            <kbd className="px-1.5 py-0.5 rounded border border-[var(--memphis-pink)] text-[var(--memphis-pink)] text-xs">
              j
            </kbd>
            {' '}to continue
          </span>
          <h2 className="text-3xl font-bold tracking-tight mt-1" style={{ color: accentColor }}>
            {sectionLabel}
          </h2>
          {total > 1 && (
            <p className="text-xs text-[var(--memphis-text-muted)] mt-1">
              {index + 1} of {total}
            </p>
          )}
        </div>
        <div className="flex-1 flex items-center justify-center relative z-10">
          <div className="text-[var(--memphis-text-muted)] text-sm italic">loading post...</div>
        </div>
      </div>
    );
  }

  if (error || !post) {
    return (
      <div className="relative flex flex-col h-full w-full overflow-hidden">
        <div className="text-center pt-6 pb-2 relative z-10">
          <span className="text-sm text-[var(--memphis-text-muted)]">
            <kbd className="px-1.5 py-0.5 rounded border border-[var(--memphis-pink)] text-[var(--memphis-pink)] text-xs">
              j
            </kbd>
            {' '}to continue
          </span>
          <h2 className="text-3xl font-bold tracking-tight mt-1" style={{ color: accentColor }}>
            {sectionLabel}
          </h2>
        </div>
        <div className="flex-1 flex items-center justify-center relative z-10">
          <div className="text-[var(--memphis-text-muted)] text-sm">{error || 'Post unavailable'}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden">
      {/* Section header — big and colorful (z-10 above cover photo) */}
      <div className="text-center pt-6 pb-2 relative z-10">
        <span className="text-sm text-[var(--memphis-text-muted)]">
          <kbd className="px-1.5 py-0.5 rounded border border-[var(--memphis-pink)] text-[var(--memphis-pink)] text-xs">
            j
          </kbd>
          {' '}to continue
        </span>
        <h2 className="text-3xl font-bold tracking-tight mt-1" style={{ color: accentColor }}>
          {sectionLabel}
        </h2>
        {total > 1 && (
          <p className="text-xs text-[var(--memphis-text-muted)] mt-1">
            {index + 1} of {total}
          </p>
        )}
      </div>

      {/* Post(s) in colored outline (z-10, solid bg) */}
      <div className="flex-1 relative z-10 overflow-auto">
        <div
          className="rounded-lg border-2 overflow-hidden w-full"
          style={{ borderColor: accentColor, background: getPhaseBackground('beginning'), borderRadius: '0.5rem', maxHeight: '80vh' }}
        >
          {/* Reply/quote/mention post (theirs) — actionable */}
          <PostCard
            post={post}
            isFocused={true}
            onLike={handleLike}
            onBoost={handleBoost}
            onFollow={handleFollow}
            onReply={handleReply}
          />
        </div>
      </div>
    </div>
  );
}
