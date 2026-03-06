// Transform Mastodon API types → internal Post/PostAuthor types
// Core protocol bridge between Mastodon REST API and JKLB UI layer.

import type {
  MastodonStatus,
  MastodonAccount,
} from './mastodon-types';
import type {
  Post,
  PostAuthor,
} from '../types';
import { parseMastodonHTML } from './mastodon-html';
import { transformEmbed } from './embed-utils';

const MISSING_HEADER_PATTERN = /missing\.png/;

/**
 * Transform a Mastodon account into a PostAuthor.
 */
export function transformAccount(account: MastodonAccount): PostAuthor {
  const banner = account.header && !MISSING_HEADER_PATTERN.test(account.header)
    ? account.header
    : undefined;

  // Strip HTML from bio (account.note is HTML)
  const description = account.note
    ? parseMastodonHTML(account.note).text.trim() || undefined
    : undefined;

  return {
    did: account.id,
    handle: account.acct,
    displayName: account.display_name || undefined,
    avatar: account.avatar,
    description,
    banner,
    profileUrl: account.url,
  };
}

/**
 * Transform a MastodonStatus into an internal Post.
 * Handles reblogs by recursively transforming the inner status.
 */
export function transformStatus(status: MastodonStatus): Post {
  // Reblogs: the outer status is the booster, the inner reblog is the content
  if (status.reblog) {
    const innerPost = transformStatus(status.reblog);
    return {
      ...innerPost,
      repostReason: {
        by: transformAccount(status.account),
        indexedAt: status.created_at,
      },
    };
  }

  const parsed = parseMastodonHTML(status.content);

  return {
    uri: `mastodon:${status.id}`,
    cid: status.id,
    author: transformAccount(status.account),
    text: parsed.text,
    indexedAt: status.created_at,
    embed: transformEmbed(status, transformAccount),
    isLiked: status.favourited ?? false,
    isReposted: status.reblogged ?? false,
    nativeUrl: status.url ?? undefined,
    likeUri: status.favourited ? status.id : undefined,
    repostUri: status.reblogged ? status.id : undefined,
    linkFacets: parsed.linkFacets.length > 0 ? parsed.linkFacets : undefined,
    mentionFacets: parsed.mentionFacets.length > 0 ? parsed.mentionFacets : undefined,
    hashtagFacets: parsed.hashtagFacets.length > 0 ? parsed.hashtagFacets : undefined,
    replyParent: status.in_reply_to_id
      ? {
          uri: `mastodon:${status.in_reply_to_id}`,
          author: {
            did: status.in_reply_to_account_id ?? '',
            handle: '',
          },
        }
      : undefined,
    replyRoot: status.in_reply_to_id
      ? { uri: `mastodon:${status.in_reply_to_id}` }
      : undefined,
  };
}
