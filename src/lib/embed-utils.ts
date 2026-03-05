// Embed transformation utilities
// Phase 0: AT Proto embed logic removed. Stubs only.
// Real Mastodon embed handling added in Phase 2 (TASK-18).

import type { PostEmbed, RichLinkFacet } from '../types';

/**
 * Extract link facets from content.
 * Phase 0 stub: returns empty array.
 * Will be rewritten in Phase 2 to work with Mastodon HTML parser output.
 */
export function extractLinkFacets(_facets: unknown): RichLinkFacet[] {
  return [];
}

/**
 * Transform an API embed to our PostEmbed type.
 * Phase 0 stub: returns undefined.
 * Will be rewritten in Phase 2 (TASK-18) to handle Mastodon media_attachments, cards, quotes.
 */
export function transformEmbed(_apiEmbed: unknown): PostEmbed | undefined {
  return undefined;
}
