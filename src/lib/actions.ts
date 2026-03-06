import type { Post, LikedPost, SessionMetrics } from '../types';
import { favouriteStatus, unfavouriteStatus, reblogStatus, unreblogStatus, createStatus, followAccount, unfollowAccount } from './mastodon-client';

export interface ToggleLikeResult {
  success: boolean;
  isLiked: boolean;
  likeUri?: string;
  error?: string;
}

export async function toggleLike(
  accessToken: string,
  post: Post
): Promise<ToggleLikeResult> {
  const statusId = post.cid;
  try {
    if (post.isLiked) {
      await unfavouriteStatus(accessToken, statusId);
      return { success: true, isLiked: false };
    } else {
      await favouriteStatus(accessToken, statusId);
      return { success: true, isLiked: true, likeUri: statusId };
    }
  } catch (err) {
    return { success: false, isLiked: post.isLiked, likeUri: post.likeUri, error: String(err) };
  }
}

export interface ToggleRepostResult {
  success: boolean;
  isReposted: boolean;
  repostUri?: string;
  error?: string;
}

export async function toggleRepost(
  accessToken: string,
  post: Post
): Promise<ToggleRepostResult> {
  const statusId = post.cid;
  try {
    if (post.isReposted) {
      await unreblogStatus(accessToken, statusId);
      return { success: true, isReposted: false };
    } else {
      await reblogStatus(accessToken, statusId);
      return { success: true, isReposted: true, repostUri: statusId };
    }
  } catch (err) {
    return { success: false, isReposted: post.isReposted, repostUri: post.repostUri, error: String(err) };
  }
}

export interface CreateReplyResult {
  success: boolean;
  uri?: string;
  cid?: string;
  error?: string;
}

export async function createReply(
  accessToken: string,
  post: Post,
  text: string,
  _image?: File | null
): Promise<CreateReplyResult> {
  const statusId = post.cid;
  try {
    const result = await createStatus(accessToken, {
      status: text,
      in_reply_to_id: statusId,
    });
    return { success: true, uri: `mastodon:${result.id}`, cid: result.id };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

export interface CreateQuotePostResult {
  success: boolean;
  uri?: string;
  cid?: string;
  error?: string;
}

export async function createQuotePost(
  accessToken: string,
  quotedPost: Post,
  text: string,
  _image?: File | null
): Promise<CreateQuotePostResult> {
  const statusId = quotedPost.cid;
  try {
    const result = await createStatus(accessToken, {
      status: text,
      quote_id: statusId,
    });
    return { success: true, uri: `mastodon:${result.id}`, cid: result.id };
  } catch (err) {
    // Fallback: include the post URL in the text body
    if (quotedPost.nativeUrl) {
      try {
        const fallbackResult = await createStatus(accessToken, {
          status: `${text}\n\n${quotedPost.nativeUrl}`,
        });
        return { success: true, uri: `mastodon:${fallbackResult.id}`, cid: fallbackResult.id };
      } catch (fallbackErr) {
        return { success: false, error: String(fallbackErr) };
      }
    }
    return { success: false, error: String(err) };
  }
}

export interface CreatePostResult {
  success: boolean;
  uri?: string;
  cid?: string;
  error?: string;
}

export async function createPost(
  _accessToken: string,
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
  accessToken: string,
  _userDid: string,
  authorDid: string
): Promise<UnfollowResult> {
  try {
    await unfollowAccount(accessToken, authorDid);
    return { success: true };
  } catch (err) {
    return { success: false, error: String(err) };
  }
}

export interface ToggleFollowResult {
  success: boolean;
  isFollowing: boolean;
  followUri?: string;
  error?: string;
}

export async function toggleFollow(
  accessToken: string,
  authorDid: string,
  currentFollowUri?: string
): Promise<ToggleFollowResult> {
  try {
    if (currentFollowUri) {
      const rel = await unfollowAccount(accessToken, authorDid);
      return { success: true, isFollowing: rel.following };
    } else {
      const rel = await followAccount(accessToken, authorDid);
      return { success: true, isFollowing: rel.following, followUri: authorDid };
    }
  } catch (err) {
    return { success: false, isFollowing: !!currentFollowUri, followUri: currentFollowUri, error: String(err) };
  }
}

export interface CreateAwardNominationPostResult {
  success: boolean;
  uri?: string;
  cid?: string;
  error?: string;
}

export async function createAwardNominationPost(
  accessToken: string,
  quotedPost: LikedPost | null,
  _metrics: SessionMetrics,
  postText: string,
  _image?: File | null
): Promise<CreateAwardNominationPostResult> {
  if (!quotedPost) {
    return { success: false, error: 'No post selected for nomination' };
  }

  const statusId = quotedPost.cid;

  try {
    // Use quote_id for a proper quote post (Mastodon 4.x+)
    const result = await createStatus(accessToken, {
      status: postText,
      quote_id: statusId,
    });
    return { success: true, uri: `mastodon:${result.id}`, cid: result.id };
  } catch (err) {
    // Fallback: include the post URL in the text body for instances without quote support
    const quotedPostUrl = `https://theforkiverse.com/@${quotedPost.authorHandle}/${quotedPost.cid}`;
    try {
      const fallbackResult = await createStatus(accessToken, {
        status: `${postText}\n\n${quotedPostUrl}`,
      });
      return { success: true, uri: `mastodon:${fallbackResult.id}`, cid: fallbackResult.id };
    } catch (fallbackErr) {
      return { success: false, error: String(fallbackErr) };
    }
  }
}
