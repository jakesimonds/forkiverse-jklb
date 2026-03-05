// Transform Mastodon API types → internal Post/PostAuthor types
// Core protocol bridge between Mastodon REST API and JKLB UI layer.

import type {
  MastodonStatus,
  MastodonAccount,
  MastodonMediaAttachment,
} from './mastodon-types';
import type {
  Post,
  PostAuthor,
  PostEmbed,
  PostImage,
  PostVideo,
  PostExternal,
  QuotedPost,
} from '../types';
import { parseMastodonHTML } from './mastodon-html';

const MISSING_HEADER_PATTERN = /missing\.png/;

/**
 * Transform a Mastodon account into a PostAuthor.
 */
export function transformAccount(account: MastodonAccount): PostAuthor {
  const banner = account.header && !MISSING_HEADER_PATTERN.test(account.header)
    ? account.header
    : undefined;

  return {
    did: account.id,
    handle: account.acct,
    displayName: account.display_name || undefined,
    avatar: account.avatar,
    banner,
  };
}

/**
 * Build a PostEmbed from Mastodon media_attachments, card, and quote fields.
 */
function buildEmbed(status: MastodonStatus): PostEmbed | undefined {
  // Images
  const imageAttachments = status.media_attachments.filter(
    (m) => m.type === 'image'
  );
  if (imageAttachments.length > 0) {
    return {
      type: 'images',
      images: imageAttachments.map(transformImage),
    };
  }

  // Video or GIFv
  const videoAttachment = status.media_attachments.find(
    (m) => m.type === 'video' || m.type === 'gifv'
  );
  if (videoAttachment) {
    return {
      type: 'video',
      video: transformVideo(videoAttachment),
    };
  }

  // Quote post (Mastodon 4.x)
  if (status.quote) {
    const quotedPost = transformQuotedPost(status.quote);
    // If the quote also has media, use recordWithMedia
    const quoteImages = status.media_attachments.filter(
      (m) => m.type === 'image'
    );
    if (quoteImages.length > 0) {
      return {
        type: 'recordWithMedia',
        record: quotedPost,
        images: quoteImages.map(transformImage),
      };
    }
    return {
      type: 'record',
      record: quotedPost,
    };
  }

  // Link preview card
  if (status.card) {
    return {
      type: 'external',
      external: transformCard(status.card),
    };
  }

  return undefined;
}

function transformImage(attachment: MastodonMediaAttachment): PostImage {
  return {
    thumb: attachment.preview_url ?? attachment.url,
    fullsize: attachment.url,
    alt: attachment.description ?? '',
    aspectRatio: attachment.meta?.original?.width && attachment.meta?.original?.height
      ? { width: attachment.meta.original.width, height: attachment.meta.original.height }
      : undefined,
  };
}

function transformVideo(attachment: MastodonMediaAttachment): PostVideo {
  return {
    playlist: attachment.url, // Direct MP4, not HLS
    thumbnail: attachment.preview_url ?? undefined,
    aspectRatio: attachment.meta?.original?.width && attachment.meta?.original?.height
      ? { width: attachment.meta.original.width, height: attachment.meta.original.height }
      : undefined,
  };
}

function transformCard(card: { url: string; title: string; description: string; image: string | null }): PostExternal {
  return {
    uri: card.url,
    title: card.title,
    description: card.description,
    thumb: card.image ?? undefined,
  };
}

function transformQuotedPost(status: MastodonStatus): QuotedPost {
  const parsed = parseMastodonHTML(status.content);
  const embed = buildEmbed(status);

  return {
    uri: `mastodon:${status.id}`,
    cid: status.id,
    author: transformAccount(status.account),
    text: parsed.text,
    indexedAt: status.created_at,
    images: embed?.type === 'images' ? embed.images : undefined,
    video: embed?.type === 'video' ? embed.video : undefined,
    external: embed?.type === 'external' ? embed.external : undefined,
    linkFacets: parsed.linkFacets.length > 0 ? parsed.linkFacets : undefined,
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
    embed: buildEmbed(status),
    isLiked: status.favourited ?? false,
    isReposted: status.reblogged ?? false,
    likeUri: status.favourited ? status.id : undefined,
    repostUri: status.reblogged ? status.id : undefined,
    linkFacets: parsed.linkFacets.length > 0 ? parsed.linkFacets : undefined,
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
