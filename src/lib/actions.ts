// User actions for interacting with posts
// Phase 0: All write operations are no-ops (read-only mode).
// Real Mastodon API calls added in Phase 6.

import type { Post, LikedPost, SessionMetrics } from '../types';

export interface ToggleLikeResult {
  success: boolean;
  isLiked: boolean;
  likeUri?: string;
  error?: string;
}

export async function toggleLike(
  post: Post
): Promise<ToggleLikeResult> {
  return {
    success: false,
    isLiked: post.isLiked,
    likeUri: post.likeUri,
    error: 'Read-only mode',
  };
}

export interface ToggleRepostResult {
  success: boolean;
  isReposted: boolean;
  repostUri?: string;
  error?: string;
}

export async function toggleRepost(
  post: Post
): Promise<ToggleRepostResult> {
  return {
    success: false,
    isReposted: post.isReposted,
    repostUri: post.repostUri,
    error: 'Read-only mode',
  };
}

export interface CreateReplyResult {
  success: boolean;
  uri?: string;
  cid?: string;
  error?: string;
}

export async function createReply(
  _post: Post,
  _text: string,
  _image?: File | null
): Promise<CreateReplyResult> {
  return {
    success: false,
    error: 'Read-only mode',
  };
}

export interface CreateQuotePostResult {
  success: boolean;
  uri?: string;
  cid?: string;
  error?: string;
}

export async function createQuotePost(
  _quotedPost: Post,
  _text: string,
  _image?: File | null
): Promise<CreateQuotePostResult> {
  return {
    success: false,
    error: 'Read-only mode',
  };
}

export interface CreatePostResult {
  success: boolean;
  uri?: string;
  cid?: string;
  error?: string;
}

export async function createPost(
  _text: string
): Promise<CreatePostResult> {
  return {
    success: false,
    error: 'Read-only mode',
  };
}

export interface UnfollowResult {
  success: boolean;
  error?: string;
}

export async function unfollowAuthor(
  _userDid: string,
  _authorDid: string
): Promise<UnfollowResult> {
  return {
    success: false,
    error: 'Read-only mode',
  };
}

export interface ToggleFollowResult {
  success: boolean;
  isFollowing: boolean;
  followUri?: string;
  error?: string;
}

export async function toggleFollow(
  _authorDid: string,
  _currentFollowUri?: string
): Promise<ToggleFollowResult> {
  return {
    success: false,
    isFollowing: !!_currentFollowUri,
    followUri: _currentFollowUri,
    error: 'Read-only mode',
  };
}

export interface CreateAwardNominationPostResult {
  success: boolean;
  uri?: string;
  cid?: string;
  error?: string;
}

export async function createAwardNominationPost(
  _quotedPost: LikedPost | null,
  _metrics: SessionMetrics,
  _postText: string,
  _image?: File | null
): Promise<CreateAwardNominationPostResult> {
  return {
    success: false,
    error: 'Read-only mode',
  };
}
