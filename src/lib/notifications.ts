/**
 * Notification utilities for Forkiverse JKLB
 * Handles tracking of "seen" notifications via a seenAt timestamp cursor
 *
 * The seenAt cursor stores the timestamp of when the user last finished the Beginning flow.
 * useBeginning filters out notifications older than seenAt entirely — they never enter
 * the flow. Only notifications with indexedAt > seenAt are fetched into the Beginning sequence.
 */

import { STORAGE_KEYS } from '../types';
import { TEST_NOTIFICATIONS } from './flags';
import { fetchNotifications } from './mastodon-client';
import type { MastodonNotification, MastodonAccount } from './mastodon-types';
import { parseMastodonHTML } from './mastodon-html';
import type {
  NotificationsByType,
  BeginningNotification,
  NotificationActor,
  UnactionableGroup,
  UnactionableSlide,
} from '../hooks/useBeginning';

/**
 * Get the timestamp when user last viewed notifications
 * Returns null if never viewed (all notifications are "new")
 */
export function getNotificationsSeenAt(): string | null {
  try {
    const value = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_SEEN_AT);
    return value;
  } catch {
    console.error('Failed to read notificationsSeenAt from localStorage');
    return null;
  }
}

/**
 * Update the seenAt cursor to now
 * Called when the Beginning flow reaches 'done' stage (see useBeginning.ts)
 */
export function markNotificationsAsSeen(): void {
  try {
    const now = new Date().toISOString();
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_SEEN_AT, now);
  } catch (error) {
    console.error('Failed to save notificationsSeenAt to localStorage', error);
  }
}

/**
 * Check if a notification is "new" (unseen)
 * A notification is new if its indexedAt timestamp is after the seenAt cursor
 *
 * @param notificationTimestamp - ISO timestamp from notification's indexedAt
 * @param seenAt - ISO timestamp from getNotificationsSeenAt() (or null if never viewed)
 * @returns true if the notification is new/unseen
 */
export function isNotificationNew(notificationTimestamp: string, seenAt: string | null): boolean {
  // If never viewed, all notifications are new
  if (!seenAt) {
    return true;
  }

  try {
    const notifTime = new Date(notificationTimestamp).getTime();
    const seenTime = new Date(seenAt).getTime();
    return notifTime > seenTime;
  } catch {
    // If date parsing fails, assume not new (safer default)
    return false;
  }
}

/**
 * Fake notification data for testing
 * Mimics the shape of AppBskyNotificationListNotifications.Notification
 */
interface FakeNotification {
  uri: string;
  cid: string;
  author: {
    did: string;
    handle: string;
    displayName?: string;
    avatar?: string;
  };
  reason: 'like' | 'repost' | 'follow' | 'mention' | 'quote' | 'reply';
  reasonSubject?: string;
  isRead: boolean;
  indexedAt: string;
}

/**
 * Generate fake notifications for testing
 * Phase 0: AT Proto test fixtures removed. Returns empty.
 * Real Mastodon notifications added in Phase 7 (TASK-43).
 */
function generateFakeNotifications(): FakeNotification[] {
  return [];
}

/**
 * Get fake test notifications (if TEST_NOTIFICATIONS flag is on)
 * Returns empty array if flag is off
 */
export function getTestNotifications(): FakeNotification[] {
  if (!TEST_NOTIFICATIONS) {
    return [];
  }
  return generateFakeNotifications();
}

/**
 * Check if there are unread notifications by comparing newest notification timestamp
 * with the last-seen timestamp
 *
 * @param newestNotificationTime - ISO timestamp of the newest notification
 * @returns true if there are unread notifications
 */
export function hasUnreadNotifications(newestNotificationTime: string | null): boolean {
  if (!newestNotificationTime) {
    return false;
  }

  const seenAt = getNotificationsSeenAt();

  // If never viewed notifications, any notification is unread
  if (!seenAt) {
    return true;
  }

  try {
    const newestTime = new Date(newestNotificationTime).getTime();
    const seenTime = new Date(seenAt).getTime();
    return newestTime > seenTime;
  } catch {
    // If date parsing fails, assume no unread (safer default)
    return false;
  }
}

// ── Mastodon notification fetch & transform ─────────────────────────

const MISSING_HEADER_PATTERN = /missing\.png/;

function mastodonAccountToActor(account: MastodonAccount): NotificationActor {
  return {
    did: account.id,
    handle: account.acct,
    displayName: account.display_name || undefined,
    avatar: account.avatar,
    description: account.note
      ? parseMastodonHTML(account.note).text.trim() || undefined
      : undefined,
    banner: account.header && !MISSING_HEADER_PATTERN.test(account.header)
      ? account.header
      : undefined,
    profileUrl: account.url,
  };
}

function mastodonToBeginningNotification(
  notif: MastodonNotification,
  type: BeginningNotification['type'],
  seenAt: string | null,
): BeginningNotification {
  return {
    type,
    actor: mastodonAccountToActor(notif.account),
    timestamp: notif.created_at,
    isNew: isNotificationNew(notif.created_at, seenAt),
    reasonSubject: notif.status?.uri ?? undefined,
    uri: notif.status?.uri ?? undefined,
  };
}

/**
 * Build unactionable slides from groups of likes and boosts.
 * Groups likes by post, groups boosts by post, then creates slides.
 */
function buildUnactionableSlides(groups: UnactionableGroup[]): UnactionableSlide[] {
  const slides: UnactionableSlide[] = [];

  // Collect all posts with likers
  const likeItems = groups
    .filter(g => g.likers.length > 0)
    .map(g => ({ postUri: g.postUri, actors: g.likers }));
  if (likeItems.length > 0) {
    slides.push({ type: 'like', items: likeItems });
  }

  // Collect all posts with boosters
  const boostItems = groups
    .filter(g => g.boosters.length > 0)
    .map(g => ({ postUri: g.postUri, actors: g.boosters }));
  if (boostItems.length > 0) {
    slides.push({ type: 'boost', items: boostItems });
  }

  return slides;
}

/**
 * Transform raw Mastodon notifications into the NotificationsByType shape
 * used by the Beginning flow.
 */
export function transformNotifications(
  notifications: MastodonNotification[],
  seenAt: string | null,
): NotificationsByType {
  const followers: BeginningNotification[] = [];
  const quotePosts: BeginningNotification[] = [];
  const replies: BeginningNotification[] = [];
  const mentions: BeginningNotification[] = [];

  // Group likes and boosts by post URI for unactionable display
  const unactionableMap = new Map<string, UnactionableGroup>();

  for (const notif of notifications) {
    // Filter to new notifications only
    if (!isNotificationNew(notif.created_at, seenAt)) continue;

    switch (notif.type) {
      case 'favourite': {
        const postUri = notif.status?.uri ?? '';
        if (!postUri) break;
        if (!unactionableMap.has(postUri)) {
          unactionableMap.set(postUri, { postUri, likers: [], boosters: [] });
        }
        unactionableMap.get(postUri)!.likers.push(mastodonAccountToActor(notif.account));
        break;
      }
      case 'reblog': {
        const postUri = notif.status?.uri ?? '';
        if (!postUri) break;
        if (!unactionableMap.has(postUri)) {
          unactionableMap.set(postUri, { postUri, likers: [], boosters: [] });
        }
        unactionableMap.get(postUri)!.boosters.push(mastodonAccountToActor(notif.account));
        break;
      }
      case 'follow':
        followers.push(mastodonToBeginningNotification(notif, 'follow', seenAt));
        break;
      case 'mention':
        // Mentions that are replies (have in_reply_to_id) go to replies
        if (notif.status?.in_reply_to_id) {
          replies.push(mastodonToBeginningNotification(notif, 'reply', seenAt));
        } else {
          mentions.push(mastodonToBeginningNotification(notif, 'mention', seenAt));
        }
        break;
      case 'status':
        // "status" type = someone you follow posted; treat replies as replies
        if (notif.status?.in_reply_to_id) {
          replies.push(mastodonToBeginningNotification(notif, 'reply', seenAt));
        }
        break;
    }
  }

  const unactionable = [...unactionableMap.values()];
  const unactionableSlides = buildUnactionableSlides(unactionable);

  return {
    unactionable,
    unactionableSlides,
    followers,
    quotePosts,
    replies,
    mentions,
  };
}

export interface FetchNotificationsResult {
  byType: NotificationsByType;
  raw: MastodonNotification[];
}

/**
 * Fetch notifications from Mastodon and transform into Beginning flow categories.
 * Also returns raw notifications so callers can populate the chorus.
 * Requires an auth token.
 */
export async function fetchAndTransformNotifications(
  token: string,
): Promise<FetchNotificationsResult> {
  const seenAt = getNotificationsSeenAt();

  const notifications = await fetchNotifications(token, {
    limit: 50,
    types: ['favourite', 'reblog', 'follow', 'mention', 'status'],
  });

  return {
    byType: transformNotifications(notifications, seenAt),
    raw: notifications,
  };
}
