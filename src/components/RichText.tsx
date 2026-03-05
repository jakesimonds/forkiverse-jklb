/**
 * RichText - Renders post text with highlighted links, mentions, and hashtags
 *
 * Takes post text and facets (links, mentions, hashtags with byte positions)
 * and renders the text with styled, clickable spans. The active link (for O key)
 * is highlighted with underline.
 */

import type { RichLinkFacet, MentionFacet, HashtagFacet } from '../types';

interface RichTextProps {
  text: string;
  linkFacets?: RichLinkFacet[];
  mentionFacets?: MentionFacet[];
  hashtagFacets?: HashtagFacet[];
  /** URL of the link that should be highlighted (the one O would open) */
  activeUrl?: string;
  className?: string;
}

/**
 * Convert UTF-8 byte offset to JavaScript string index (UTF-16 code units).
 * Mastodon HTML parser produces byte offsets, but JS strings use code unit indices.
 */
function byteOffsetToCharIndex(text: string, byteOffset: number): number {
  const encoder = new TextEncoder();
  let byteCount = 0;
  let charIndex = 0;

  for (const char of text) {
    if (byteCount >= byteOffset) break;
    byteCount += encoder.encode(char).length;
    charIndex += char.length; // Handle surrogate pairs
  }

  return charIndex;
}

type SegmentKind = 'text' | 'link' | 'mention' | 'hashtag';

interface TextSegment {
  type: SegmentKind;
  content: string;
  url?: string;
  isActive?: boolean;
}

/**
 * Unified facet with a kind discriminator for merging and sorting.
 */
interface UnifiedFacet {
  kind: 'link' | 'mention' | 'hashtag';
  url: string;
  byteStart: number;
  byteEnd: number;
}

/**
 * Split text into segments based on all facet types.
 * Returns array of text, link, mention, and hashtag segments in order.
 */
function segmentText(
  text: string,
  linkFacets: RichLinkFacet[],
  mentionFacets: MentionFacet[],
  hashtagFacets: HashtagFacet[],
  activeUrl?: string
): TextSegment[] {
  // Merge all facets into a single sorted list
  const allFacets: UnifiedFacet[] = [
    ...linkFacets.map((f) => ({ kind: 'link' as const, url: f.url, byteStart: f.byteStart, byteEnd: f.byteEnd })),
    ...mentionFacets.map((f) => ({ kind: 'mention' as const, url: f.url, byteStart: f.byteStart, byteEnd: f.byteEnd })),
    ...hashtagFacets.map((f) => ({ kind: 'hashtag' as const, url: f.url, byteStart: f.byteStart, byteEnd: f.byteEnd })),
  ].sort((a, b) => a.byteStart - b.byteStart);

  if (allFacets.length === 0) {
    return [{ type: 'text', content: text }];
  }

  const segments: TextSegment[] = [];
  let lastCharIndex = 0;

  for (const facet of allFacets) {
    const startChar = byteOffsetToCharIndex(text, facet.byteStart);
    const endChar = byteOffsetToCharIndex(text, facet.byteEnd);

    // Add text before this facet
    if (startChar > lastCharIndex) {
      segments.push({
        type: 'text',
        content: text.slice(lastCharIndex, startChar),
      });
    }

    // Add the facet segment
    segments.push({
      type: facet.kind,
      content: text.slice(startChar, endChar),
      url: facet.url,
      isActive: facet.kind === 'link' && facet.url === activeUrl,
    });

    lastCharIndex = endChar;
  }

  // Add any remaining text after the last facet
  if (lastCharIndex < text.length) {
    segments.push({
      type: 'text',
      content: text.slice(lastCharIndex),
    });
  }

  return segments;
}

export function RichText({ text, linkFacets, mentionFacets, hashtagFacets, activeUrl, className }: RichTextProps) {
  const segments = segmentText(text, linkFacets || [], mentionFacets || [], hashtagFacets || [], activeUrl);

  return (
    <p className={className}>
      {segments.map((segment, index) => {
        if (segment.type === 'text') {
          return <span key={index}>{segment.content}</span>;
        }

        // Style based on facet type
        let colorClass: string;
        if (segment.type === 'mention') {
          colorClass = 'text-[var(--memphis-pink)] hover:underline';
        } else if (segment.type === 'hashtag') {
          colorClass = 'text-[var(--memphis-cyan)] hover:underline';
        } else if (segment.isActive) {
          colorClass = 'text-[var(--memphis-yellow)] underline decoration-2 underline-offset-2 font-medium';
        } else {
          colorClass = 'text-[var(--memphis-cyan)] hover:underline';
        }

        return (
          <a
            key={index}
            href={segment.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`transition-all duration-150 ${colorClass}`}
            onClick={(e) => e.stopPropagation()}
          >
            {segment.content}
          </a>
        );
      })}
    </p>
  );
}
