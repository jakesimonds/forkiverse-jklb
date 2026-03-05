// HTML-to-text parser for Mastodon content
// Mastodon returns post content as sanitized HTML. This converts it to
// plain text + facets (links, mentions, hashtags) with byte positions.

import type { RichLinkFacet } from '../types';

export interface MentionFacet {
  url: string;
  handle: string; // e.g. "@user@instance.com"
  byteStart: number;
  byteEnd: number;
}

export interface HashtagFacet {
  url: string;
  tag: string; // e.g. "#hashtag"
  byteStart: number;
  byteEnd: number;
}

export interface ParsedContent {
  text: string;
  linkFacets: RichLinkFacet[];
  mentionFacets: MentionFacet[];
  hashtagFacets: HashtagFacet[];
}

const encoder = new TextEncoder();

function byteLength(str: string): number {
  return encoder.encode(str).length;
}

/**
 * Classify an <a> element as mention, hashtag, or regular link.
 */
function classifyAnchor(
  a: HTMLAnchorElement
): 'mention' | 'hashtag' | 'link' {
  // Hashtags: <a class="mention hashtag" rel="tag">
  if (
    a.classList.contains('hashtag') ||
    (a.getAttribute('rel') ?? '').includes('tag')
  ) {
    return 'hashtag';
  }
  // Mentions: <a class="u-url mention"> (inside <span class="h-card">)
  if (a.classList.contains('mention') || a.classList.contains('u-url')) {
    return 'mention';
  }
  return 'link';
}

/**
 * Get the display text for a link element.
 * For regular links with invisible/ellipsis spans, reconstruct from href
 * to show a clean shortened URL instead of the truncated display.
 */
function getLinkDisplayText(a: HTMLAnchorElement): string {
  const hasInvisible = a.querySelector('.invisible');
  if (hasInvisible) {
    // Mastodon truncates URLs with invisible/ellipsis spans.
    // Show a clean shortened version from the href instead.
    try {
      const url = new URL(a.href);
      const path = url.pathname + url.search + url.hash;
      const display = url.host + (path === '/' ? '' : path);
      // Trim tracking params for cleaner display
      return display.length > 50 ? display.slice(0, 47) + '…' : display;
    } catch {
      return a.textContent ?? a.href;
    }
  }
  return a.textContent ?? a.href;
}

/**
 * Parse Mastodon HTML content into plain text with facets.
 * Uses browser-native DOMParser — no external dependencies.
 */
export function parseMastodonHTML(html: string): ParsedContent {
  if (!html) {
    return { text: '', linkFacets: [], mentionFacets: [], hashtagFacets: [] };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  let text = '';
  let currentByteOffset = 0;
  const linkFacets: RichLinkFacet[] = [];
  const mentionFacets: MentionFacet[] = [];
  const hashtagFacets: HashtagFacet[] = [];

  function appendText(str: string) {
    text += str;
    currentByteOffset += byteLength(str);
  }

  function walkNode(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      appendText(node.textContent ?? '');
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    // <br> → newline
    if (tag === 'br') {
      appendText('\n');
      return;
    }

    // <a> → extract facet, then display text
    if (tag === 'a') {
      const anchor = el as HTMLAnchorElement;
      const kind = classifyAnchor(anchor);
      const href = anchor.href;

      if (kind === 'mention') {
        const displayText = anchor.textContent ?? '';
        const byteStart = currentByteOffset;
        appendText(displayText);
        const byteEnd = currentByteOffset;
        mentionFacets.push({ url: href, handle: displayText, byteStart, byteEnd });
      } else if (kind === 'hashtag') {
        const displayText = anchor.textContent ?? '';
        const byteStart = currentByteOffset;
        appendText(displayText);
        const byteEnd = currentByteOffset;
        hashtagFacets.push({ url: href, tag: displayText, byteStart, byteEnd });
      } else {
        // Regular link — use cleaned display text
        const displayText = getLinkDisplayText(anchor);
        const byteStart = currentByteOffset;
        appendText(displayText);
        const byteEnd = currentByteOffset;
        linkFacets.push({ url: href, byteStart, byteEnd });
      }
      return;
    }

    // <p> → add paragraph break (double newline) before non-first paragraphs
    if (tag === 'p') {
      if (text.length > 0) {
        appendText('\n\n');
      }
      for (const child of Array.from(el.childNodes)) {
        walkNode(child);
      }
      return;
    }

    // <span class="h-card"> — walk children (the <a> inside handles mention)
    // All other elements — walk children
    for (const child of Array.from(el.childNodes)) {
      walkNode(child);
    }
  }

  // Walk all top-level children of <body>
  for (const child of Array.from(doc.body.childNodes)) {
    walkNode(child);
  }

  // Trim trailing whitespace
  const trimmed = text.trimEnd();
  if (trimmed.length < text.length) {
    text = trimmed;
    currentByteOffset = byteLength(text);
  }

  return { text, linkFacets, mentionFacets, hashtagFacets };
}
