// Like Chorus state management utilities
// Manages the 18-member grid of users who have recently interacted with the authenticated user
// Phase 0: AT Proto fetch removed. Pure state management kept.

import type { ChorusMember, ChorusInteractionType } from '../types';
import type { MastodonNotification } from './mastodon-types';
import { parseMastodonHTML } from './mastodon-html';

/**
 * Maximum number of members in the chorus grid
 * Large value to allow filling the entire border (top + right bars)
 * AppLayout CSS uses flex-wrap to fill available space dynamically
 */
export const CHORUS_MAX_SIZE = 100;

/**
 * State for the Like Chorus feature
 */
export interface ChorusState {
  members: ChorusMember[];
  newestMemberDid: string | null;
}

/**
 * Creates an initial empty chorus state
 */
export function createInitialChorusState(): ChorusState {
  return {
    members: [],
    newestMemberDid: null,
  };
}

/**
 * Checks if a member with the given DID exists in the chorus
 */
export function isMemberInChorus(state: ChorusState, did: string): boolean {
  return state.members.some(member => member.did === did);
}

/**
 * Adds a new member to the chorus
 * - If member already exists (by DID), does nothing
 * - If chorus is full (18 members), randomly replaces one existing member
 * - Tracks the newest member for highlighting
 *
 * Returns new state (immutable)
 */
export function addMemberToChorus(
  state: ChorusState,
  newMember: ChorusMember
): ChorusState {
  // Check if member already exists
  if (isMemberInChorus(state, newMember.did)) {
    return state;
  }

  let newMembers: ChorusMember[];

  if (state.members.length >= CHORUS_MAX_SIZE) {
    // Chorus is full - remove the longest-tenured member (FIFO)
    // Find the member with the oldest enteredAt timestamp
    let oldestIndex = 0;
    let oldestTime = state.members[0].enteredAt;
    for (let i = 1; i < state.members.length; i++) {
      if (state.members[i].enteredAt < oldestTime) {
        oldestTime = state.members[i].enteredAt;
        oldestIndex = i;
      }
    }
    newMembers = [...state.members];
    newMembers[oldestIndex] = newMember;
  } else {
    // Chorus has room - add to the end
    newMembers = [...state.members, newMember];
  }

  return {
    members: newMembers,
    newestMemberDid: newMember.did,
  };
}

/**
 * Adds multiple members to the chorus
 * Members are processed in order, with earlier members taking precedence
 *
 * Returns new state (immutable)
 */
export function addMembersToChorus(
  state: ChorusState,
  newMembers: ChorusMember[]
): ChorusState {
  let currentState = state;

  for (const member of newMembers) {
    currentState = addMemberToChorus(currentState, member);
  }

  return currentState;
}

/**
 * Removes a member from the chorus by DID
 * If the removed member was the newest, clears the newest tracking
 *
 * Returns new state (immutable)
 */
export function removeMemberFromChorus(
  state: ChorusState,
  did: string
): ChorusState {
  const newMembers = state.members.filter(member => member.did !== did);

  // If nothing was removed, return original state
  if (newMembers.length === state.members.length) {
    return state;
  }

  return {
    members: newMembers,
    newestMemberDid: state.newestMemberDid === did ? null : state.newestMemberDid,
  };
}

/**
 * Clears the newest member highlight (but keeps the member)
 * Useful when user has acknowledged the new member
 *
 * Returns new state (immutable)
 */
export function clearNewestHighlight(state: ChorusState): ChorusState {
  if (state.newestMemberDid === null) {
    return state;
  }

  return {
    ...state,
    newestMemberDid: null,
  };
}

/**
 * Resets the chorus to empty state
 */
export function resetChorus(): ChorusState {
  return createInitialChorusState();
}

/**
 * Gets the count of members in the chorus
 */
export function getChorusCount(state: ChorusState): number {
  return state.members.length;
}

/**
 * Checks if the chorus is empty
 */
export function isChorusEmpty(state: ChorusState): boolean {
  return state.members.length === 0;
}

/**
 * Checks if the chorus is full (18 members)
 */
export function isChorusFull(state: ChorusState): boolean {
  return state.members.length >= CHORUS_MAX_SIZE;
}

/**
 * Notification types that indicate someone interacted with the user
 * These are the reasons we use to populate the chorus
 */
export const CHORUS_NOTIFICATION_REASONS = [
  'like',
  'repost',
  'follow',
  'mention',
  'reply',
  'quote',
] as const;

export type ChorusNotificationReason = (typeof CHORUS_NOTIFICATION_REASONS)[number];

/**
 * Notification for chorus processing (protocol-agnostic)
 */
export interface ChorusNotification {
  uri: string;
  cid: string;
  author: {
    did: string;
    handle: string;
    displayName?: string;
    avatar?: string;
    description?: string;
    profileUrl?: string;
  };
  reason: string;
  isRead: boolean;
  indexedAt: string;
}

/**
 * Maps notification reason to interaction type for color-coding
 */
function mapReasonToInteractionType(reason: string): ChorusInteractionType | undefined {
  switch (reason) {
    case 'like':
      return 'like';
    case 'follow':
      return 'follow';
    case 'repost':
      return 'repost';
    case 'quote':
      return 'quote';
    case 'reply':
      return 'reply';
    case 'mention':
      return 'mention';
    default:
      return undefined;
  }
}

/**
 * Extracts unique ChorusMember objects from notifications
 * Dedupes by DID and returns members in order of most recent notification first
 * Captures the interaction type (like/follow/repost/etc) for avatar color-coding
 */
export function extractMembersFromNotifications(
  notifications: ChorusNotification[]
): ChorusMember[] {
  const seenDids = new Set<string>();
  const members: ChorusMember[] = [];

  for (const notification of notifications) {
    const { did, handle, displayName, avatar, description, profileUrl } = notification.author;

    if (seenDids.has(did)) {
      continue;
    }

    seenDids.add(did);
    members.push({
      did,
      handle,
      displayName,
      avatar,
      description,
      profileUrl,
      enteredAt: Date.now(),
      interactionType: mapReasonToInteractionType(notification.reason),
    });
  }

  return members;
}

/**
 * Populates the chorus state from a list of notifications
 */
export function populateChorusFromNotifications(
  state: ChorusState,
  notifications: ChorusNotification[]
): ChorusState {
  const newMembers = extractMembersFromNotifications(notifications);
  return addMembersToChorus(state, newMembers);
}

/**
 * Maps Mastodon notification type to chorus notification reason.
 * Returns undefined for notification types that don't represent user interaction.
 */
function mapMastodonTypeToReason(
  type: MastodonNotification['type'],
  status: MastodonNotification['status'],
): ChorusNotificationReason | undefined {
  switch (type) {
    case 'favourite':
      return 'like';
    case 'reblog':
      return 'repost';
    case 'follow':
      return 'follow';
    case 'mention':
      // Mentions with in_reply_to_id are replies
      return status?.in_reply_to_id ? 'reply' : 'mention';
    default:
      return undefined;
  }
}

/**
 * Converts Mastodon notifications into protocol-agnostic ChorusNotification[].
 * Filters out notification types that don't represent user interaction (polls, updates, admin).
 */
export function mastodonToChorusNotifications(
  notifications: MastodonNotification[],
): ChorusNotification[] {
  const result: ChorusNotification[] = [];

  for (const notif of notifications) {
    const reason = mapMastodonTypeToReason(notif.type, notif.status);
    if (!reason) continue;

    result.push({
      uri: notif.status?.uri ?? `mastodon:notif:${notif.id}`,
      cid: notif.id,
      author: {
        did: notif.account.id,
        handle: notif.account.acct,
        displayName: notif.account.display_name || undefined,
        avatar: notif.account.avatar,
        description: notif.account.note
          ? parseMastodonHTML(notif.account.note).text.trim() || undefined
          : undefined,
        profileUrl: notif.account.url,
      },
      reason,
      isRead: false,
      indexedAt: notif.created_at,
    });
  }

  return result;
}

/**
 * Populates the chorus state directly from Mastodon notifications.
 * Convenience function: converts Mastodon notifications → ChorusNotification → ChorusMembers,
 * then adds them to the chorus state.
 */
export function populateChorusFromMastodonNotifications(
  state: ChorusState,
  notifications: MastodonNotification[],
): ChorusState {
  const chorusNotifs = mastodonToChorusNotifications(notifications);
  return populateChorusFromNotifications(state, chorusNotifs);
}
