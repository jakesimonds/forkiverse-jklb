// Embed transformation utilities for Mastodon data
// Converts Mastodon media_attachments, cards, and quotes into PostEmbed types.

import type {
  MastodonStatus,
  MastodonMediaAttachment,
} from './mastodon-types';
import type {
  PostEmbed,
  PostImage,
  PostVideo,
  PostExternal,
  QuotedPost,
  RichLinkFacet,
} from '../types';
import { parseMastodonHTML } from './mastodon-html';
import type { ParsedContent } from './mastodon-html';

/**
 * Extract link facets from parsed Mastodon HTML content.
 * Returns the linkFacets array from the HTML parser output.
 */
export function extractLinkFacets(parsed: ParsedContent): RichLinkFacet[] {
  return parsed.linkFacets;
}

/**
 * Transform a Mastodon media attachment into a PostImage.
 */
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

/**
 * Transform a Mastodon media attachment into a PostVideo.
 */
function transformVideo(attachment: MastodonMediaAttachment): PostVideo {
  return {
    playlist: attachment.url, // Direct MP4, not HLS
    thumbnail: attachment.preview_url ?? undefined,
    aspectRatio: attachment.meta?.original?.width && attachment.meta?.original?.height
      ? { width: attachment.meta.original.width, height: attachment.meta.original.height }
      : undefined,
  };
}

/**
 * Transform a Mastodon card into a PostExternal link preview.
 */
function transformCard(card: { url: string; title: string; description: string; image: string | null }): PostExternal {
  return {
    uri: card.url,
    title: card.title,
    description: card.description,
    thumb: card.image ?? undefined,
  };
}

/**
 * Transform a quoted MastodonStatus into a QuotedPost.
 * Uses transformEmbed recursively to handle media within quotes.
 */
function transformQuotedPost(
  status: MastodonStatus,
  transformAccount: (account: MastodonStatus['account']) => QuotedPost['author'],
): QuotedPost {
  const parsed = parseMastodonHTML(status.content);
  const embed = transformEmbed(status);

  return {
    uri: `mastodon:${status.id}`,
    cid: status.id,
    author: transformAccount(status.account),
    text: parsed.text,
    indexedAt: status.created_at,
    nativeUrl: status.url ?? undefined,
    images: embed?.type === 'images' ? embed.images : undefined,
    video: embed?.type === 'video' ? embed.video : undefined,
    external: embed?.type === 'external' ? embed.external : undefined,
    linkFacets: parsed.linkFacets.length > 0 ? parsed.linkFacets : undefined,
  };
}

/**
 * Build a PostEmbed from a MastodonStatus's media_attachments, card, and quote fields.
 *
 * Priority order:
 * 1. Images (media_attachments where type='image')
 * 2. Video/GIFv (media_attachments where type='video'/'gifv')
 * 3. Quote post (Mastodon 4.x quote field) — with optional media → recordWithMedia
 * 4. Link preview card
 *
 * Note: transformAccountFn is optional — only needed when quotes are present.
 * Pass it from mastodon-transform.ts to avoid circular dependencies.
 */
export function transformEmbed(
  status: MastodonStatus,
  transformAccountFn?: (account: MastodonStatus['account']) => QuotedPost['author'],
): PostEmbed | undefined {
  // Images
  const attachments = status.media_attachments ?? [];
  const imageAttachments = attachments.filter(
    (m) => m.type === 'image'
  );
  if (imageAttachments.length > 0) {
    return {
      type: 'images',
      images: imageAttachments.map(transformImage),
    };
  }

  // Video or GIFv
  const videoAttachment = attachments.find(
    (m) => m.type === 'video' || m.type === 'gifv'
  );
  if (videoAttachment) {
    return {
      type: 'video',
      video: transformVideo(videoAttachment),
    };
  }

  // Quote post (Mastodon 4.x)
  if (status.quote && status.quote.account && transformAccountFn) {
    const quotedPost = transformQuotedPost(status.quote, transformAccountFn);
    // If the quoting status also has media, use recordWithMedia
    const quoteImages = attachments.filter(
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
