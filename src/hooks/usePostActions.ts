// usePostActions hook - React hook for post action handlers
// Encapsulates like, boost, reply, quote, post, unfollow, and composer submit logic
// Phase 0: All actions are no-ops (read-only mode). Real API calls in Phase 6.

import { useState, useCallback } from 'react';
import type { Post, FeedItem } from '../types';
import { isPostFeedItem } from '../types';
import type { PanelView } from '../types';
import { toggleLike, toggleRepost, toggleFollow, createReply, createQuotePost, unfollowAuthor } from '../lib/actions';
import {
  trackLike,
  trackUnlike,
  trackRepost,
  trackUnrepost,
  trackReply,
  trackUnfollow,
  addLikedPost,
  removeLikedPost,
} from '../lib/session';
import { useToast } from '../lib/ToastContext';

/**
 * Focus target indicates which part of the post UI is focused
 * 'main' = the main post, 'quote' = the quoted post within
 */
export type FocusTarget = 'main' | 'quote';

/**
 * Parameters for the usePostActions hook
 */
export interface UsePostActionsParams {
  isAuthenticated: boolean;
  accessToken?: string;
  focusTarget: FocusTarget;
  currentPost: Post | null;
  isInThreadView: boolean;
  threadPosts: Post[];
  threadIndex: number;
  // Callbacks for state updates that live in App.tsx
  setFeedItems: React.Dispatch<React.SetStateAction<FeedItem[]>>;
  setThreadPosts: React.Dispatch<React.SetStateAction<Post[]>>;
  setShowLoginPrompt: React.Dispatch<React.SetStateAction<boolean>>;
  openPanel: (panel: PanelView) => void;
  closePanel: () => void;
}

/**
 * Return type for the usePostActions hook
 */
export interface UsePostActionsReturn {
  // Action handlers
  handleLike: () => Promise<void>;
  handleBoost: () => Promise<void>;
  handleReply: () => void;
  handleQuote: () => void;
  handleUnfollow: () => Promise<void>;
  handleFollow: () => Promise<void>;
  handleSubmitComposer: (text: string, mode?: 'reply' | 'quote') => Promise<void>;
  // Composer state (managed by hook)
  composerTarget: Post | null;
  setComposerTarget: React.Dispatch<React.SetStateAction<Post | null>>;
  isSubmittingComposer: boolean;
}

/**
 * Helper to get the target post based on focus and thread state
 */
function getTargetPost(
  focusTarget: FocusTarget,
  currentPost: Post | null,
  isInThreadView: boolean,
  threadPosts: Post[],
  threadIndex: number
): Post | null {
  if (isInThreadView && threadPosts.length > 0) {
    return threadPosts[threadIndex] ?? null;
  }
  if (focusTarget === 'main') {
    return currentPost;
  }
  if (focusTarget === 'quote') {
    const quotedPost = currentPost?.embed?.record;
    if (quotedPost) {
      return {
        uri: quotedPost.uri,
        cid: quotedPost.cid,
        author: quotedPost.author,
        text: quotedPost.text,
        indexedAt: quotedPost.indexedAt,
        isLiked: false,
        isReposted: false,
      };
    }
  }
  return null;
}

/**
 * Custom hook for managing post action handlers
 * Phase 0: All actions call no-op stubs from actions.ts
 */
export function usePostActions({
  isAuthenticated,
  accessToken,
  focusTarget,
  currentPost,
  isInThreadView,
  threadPosts,
  threadIndex,
  setFeedItems,
  setThreadPosts,
  setShowLoginPrompt,
  openPanel,
  closePanel,
}: UsePostActionsParams): UsePostActionsReturn {
  const [composerTarget, setComposerTarget] = useState<Post | null>(null);
  const [isSubmittingComposer, setIsSubmittingComposer] = useState(false);
  const { showError, showSuccess } = useToast();

  const handleLike = useCallback(async () => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }

    const targetPost = getTargetPost(focusTarget, currentPost, isInThreadView, threadPosts, threadIndex);
    if (!targetPost) return;

    const originalIsLiked = targetPost.isLiked;
    const originalLikeUri = targetPost.likeUri;

    const updatePostState = (isLiked: boolean, likeUri?: string) => {
      if (isInThreadView && threadPosts.length > 0) {
        setThreadPosts((prevPosts) =>
          prevPosts.map((p) =>
            p.uri === targetPost.uri ? { ...p, isLiked, likeUri } : p
          )
        );
        setFeedItems((prevItems) =>
          prevItems.map((item) =>
            isPostFeedItem(item) && item.uri === targetPost.uri
              ? { ...item, post: { ...item.post, isLiked, likeUri } }
              : item
          )
        );
      } else if (focusTarget === 'main' && currentPost) {
        setFeedItems((prevItems) =>
          prevItems.map((item) =>
            isPostFeedItem(item) && item.uri === currentPost.uri
              ? { ...item, post: { ...item.post, isLiked, likeUri } }
              : item
          )
        );
      }
    };

    updatePostState(!originalIsLiked, originalIsLiked ? undefined : 'pending');

    const result = await toggleLike(accessToken!, targetPost);

    if (!result.success) {
      updatePostState(originalIsLiked, originalLikeUri);
      console.error('Failed to toggle like:', result.error);
    } else {
      updatePostState(result.isLiked, result.likeUri);
      if (result.isLiked) {
        trackLike();
        addLikedPost(targetPost);
      } else {
        trackUnlike();
        removeLikedPost(targetPost.uri);
      }
    }
  }, [isAuthenticated, accessToken, focusTarget, currentPost, isInThreadView, threadPosts, threadIndex, setFeedItems, setThreadPosts, setShowLoginPrompt]);

  const handleBoost = useCallback(async () => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }

    const targetPost = getTargetPost(focusTarget, currentPost, isInThreadView, threadPosts, threadIndex);
    if (!targetPost) return;

    const originalIsReposted = targetPost.isReposted;
    const originalRepostUri = targetPost.repostUri;

    const updatePostState = (isReposted: boolean, repostUri?: string) => {
      if (isInThreadView && threadPosts.length > 0) {
        setThreadPosts((prevPosts) =>
          prevPosts.map((p) =>
            p.uri === targetPost.uri ? { ...p, isReposted, repostUri } : p
          )
        );
        setFeedItems((prevItems) =>
          prevItems.map((item) =>
            isPostFeedItem(item) && item.uri === targetPost.uri
              ? { ...item, post: { ...item.post, isReposted, repostUri } }
              : item
          )
        );
      } else if (focusTarget === 'main' && currentPost) {
        setFeedItems((prevItems) =>
          prevItems.map((item) =>
            isPostFeedItem(item) && item.uri === currentPost.uri
              ? { ...item, post: { ...item.post, isReposted, repostUri } }
              : item
          )
        );
      }
    };

    updatePostState(!originalIsReposted, originalIsReposted ? undefined : 'pending');

    const result = await toggleRepost(accessToken!, targetPost);

    if (!result.success) {
      updatePostState(originalIsReposted, originalRepostUri);
      console.error('Failed to toggle repost:', result.error);
    } else {
      updatePostState(result.isReposted, result.repostUri);
      if (result.isReposted) {
        trackRepost();
      } else {
        trackUnrepost();
      }
    }
  }, [isAuthenticated, accessToken, focusTarget, currentPost, isInThreadView, threadPosts, threadIndex, setFeedItems, setThreadPosts, setShowLoginPrompt]);

  const handleReply = useCallback(() => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }

    const targetPost = getTargetPost(focusTarget, currentPost, isInThreadView, threadPosts, threadIndex);
    if (!targetPost) return;

    setComposerTarget(targetPost);
    openPanel({ type: 'composer-reply', targetUri: targetPost.uri });
  }, [isAuthenticated, focusTarget, currentPost, isInThreadView, threadPosts, threadIndex, setShowLoginPrompt, openPanel]);

  const handleQuote = useCallback(() => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }

    const targetPost = getTargetPost(focusTarget, currentPost, isInThreadView, threadPosts, threadIndex);
    if (!targetPost) return;

    setComposerTarget(targetPost);
    openPanel({ type: 'composer-quote', targetUri: targetPost.uri });
  }, [isAuthenticated, focusTarget, currentPost, isInThreadView, threadPosts, threadIndex, setShowLoginPrompt, openPanel]);

  const handleUnfollow = useCallback(async () => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }

    let authorDid: string | undefined;
    let authorHandle: string | undefined;

    if (focusTarget === 'main') {
      authorDid = currentPost?.author.did;
      authorHandle = currentPost?.author.handle;
    } else if (focusTarget === 'quote') {
      const quotedPost = currentPost?.embed?.record;
      if (quotedPost) {
        authorDid = quotedPost.author.did;
        authorHandle = quotedPost.author.handle;
      }
    }

    if (!authorDid) return;

    const result = await unfollowAuthor(accessToken!, authorDid, authorDid);

    if (result.success) {
      showSuccess(`Unfollowed @${authorHandle || authorDid}`);
      trackUnfollow();
    } else {
      showError(`Failed to unfollow: ${result.error || 'Unknown error'}`);
      console.error('Failed to unfollow:', result.error);
    }
  }, [isAuthenticated, accessToken, focusTarget, currentPost, setShowLoginPrompt, showSuccess, showError]);

  const handleFollow = useCallback(async () => {
    if (!isAuthenticated) {
      setShowLoginPrompt(true);
      return;
    }

    const targetPost = getTargetPost(focusTarget, currentPost, isInThreadView, threadPosts, threadIndex);
    if (!targetPost) return;

    const authorDid = targetPost.author.did;
    const authorHandle = targetPost.author.handle;
    const originalIsFollowing = targetPost.author.isFollowing ?? false;
    const originalFollowUri = targetPost.author.followUri;

    const updateAuthorFollowState = (isFollowing: boolean, followUri?: string) => {
      if (isInThreadView && threadPosts.length > 0) {
        setThreadPosts((prevPosts) =>
          prevPosts.map((p) =>
            p.author.did === authorDid
              ? { ...p, author: { ...p.author, isFollowing, followUri } }
              : p
          )
        );
      }
      setFeedItems((prevItems) =>
        prevItems.map((item) =>
          isPostFeedItem(item) && item.post.author.did === authorDid
            ? { ...item, post: { ...item.post, author: { ...item.post.author, isFollowing, followUri } } }
            : item
        )
      );
    };

    updateAuthorFollowState(!originalIsFollowing, originalIsFollowing ? undefined : 'pending');

    const result = await toggleFollow(accessToken!, authorDid, originalFollowUri);

    if (!result.success) {
      updateAuthorFollowState(originalIsFollowing, originalFollowUri);
      showError(`Failed to ${originalIsFollowing ? 'unfollow' : 'follow'}: ${result.error || 'Unknown error'}`);
      console.error('Failed to toggle follow:', result.error);
    } else {
      updateAuthorFollowState(result.isFollowing, result.followUri);
      if (result.isFollowing) {
        showSuccess(`Followed @${authorHandle}`);
      } else {
        showSuccess(`Unfollowed @${authorHandle}`);
        trackUnfollow();
      }
    }
  }, [isAuthenticated, accessToken, focusTarget, currentPost, isInThreadView, threadPosts, threadIndex, setFeedItems, setThreadPosts, setShowLoginPrompt, showSuccess, showError]);

  const handleSubmitComposer = useCallback(async (text: string, mode?: 'reply' | 'quote') => {
    if (!isAuthenticated) return;

    setIsSubmittingComposer(true);

    let result: { success: boolean; error?: string };

    const effectiveMode = mode || 'reply';

    if (effectiveMode === 'reply' && composerTarget) {
      result = await createReply(accessToken!, composerTarget, text);
      if (result.success) {
        trackReply();
      }
    } else if (effectiveMode === 'quote' && composerTarget) {
      result = await createQuotePost(accessToken!, composerTarget, text);
    } else {
      result = { success: false, error: 'Invalid composer mode' };
    }

    setIsSubmittingComposer(false);

    if (result.success) {
      setComposerTarget(null);
      closePanel();
    } else {
      console.error('Failed to submit:', result.error);
    }
  }, [isAuthenticated, accessToken, composerTarget, closePanel]);

  return {
    handleLike,
    handleBoost,
    handleReply,
    handleQuote,
    handleUnfollow,
    handleFollow,
    handleSubmitComposer,
    composerTarget,
    setComposerTarget,
    isSubmittingComposer,
  };
}
