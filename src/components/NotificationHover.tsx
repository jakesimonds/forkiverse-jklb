/**
 * NotificationHover - Context-aware hover card for notifications
 *
 * Shows different content based on notification type:
 *
 * - follow: Shows the PROFILE of the person who followed (same as ProfileHover)
 * - like/repost: Shows the POST that was liked/reposted
 * - quote/reply/mention: Shows the POST that was quoted/replied to/mentioned in
 *
 * The key insight: for engagement notifications (like, repost, quote, reply, mention),
 * users want to see WHAT was acted upon, not just WHO did it.
 *
 * Phase 0: Post fetching stubbed. Real Mastodon fetching in Phase 7.
 */

import React, { useState } from 'react';
import { ProfileHover, PROFILE_HOVER_WIDTH } from './ProfileHover';
import type { ProfileHoverData } from './ProfileHover';

/** Notification types that show post content */
type PostNotificationType = 'like' | 'repost' | 'quote' | 'reply' | 'mention';

/** Notification types that show profile content */
type ProfileNotificationType = 'follow';

/** All notification types */
export type NotificationType = PostNotificationType | ProfileNotificationType;

/** Data needed to display the hover for a notification */
export interface NotificationHoverData {
  type: NotificationType;
  /** The actor who triggered the notification */
  actor: {
    did: string;
    handle: string;
    displayName?: string;
    avatar?: string;
    description?: string;
    profileUrl?: string;
  };
  /** URI of the subject post (for like/repost/quote/reply/mention) */
  reasonSubject?: string;
}

/** Props for the NotificationHover component */
export interface NotificationHoverProps {
  notification: NotificationHoverData;
  isVisible: boolean;
  style?: React.CSSProperties;
  className?: string;
}

/** Post preview data */
interface PostPreview {
  uri: string;
  author: {
    handle: string;
    displayName?: string;
    avatar?: string;
  };
  text: string;
  indexedAt: string;
}

/** Card dimensions for positioning calculations */
export const NOTIFICATION_HOVER_WIDTH = PROFILE_HOVER_WIDTH;
export const NOTIFICATION_HOVER_HEIGHT = 220;

/**
 * Get a verb describing the notification action
 */
function getActionVerb(type: NotificationType): string {
  switch (type) {
    case 'like': return 'liked';
    case 'repost': return 'boosted';
    case 'quote': return 'quoted';
    case 'reply': return 'replied to';
    case 'mention': return 'mentioned you in';
    case 'follow': return 'followed you';
    default: return '';
  }
}

/**
 * Get color class for the notification type
 */
function getTypeColorClass(type: NotificationType): string {
  switch (type) {
    case 'like': return 'text-[var(--memphis-pink)]';
    case 'repost': return 'text-[var(--memphis-yellow)]';
    case 'follow': return 'text-[var(--memphis-cyan)]';
    case 'mention': return 'text-white';
    case 'quote': return 'text-[#ff9800]';
    case 'reply': return 'text-[#4caf50]';
    default: return 'text-white';
  }
}

/**
 * NotificationHover component
 *
 * Shows context-appropriate hover card:
 * - Follow notifications: ProfileHover (who followed you)
 * - All other notifications: Post preview (what was acted upon)
 */
export function NotificationHover({
  notification,
  isVisible,
  style,
  className = '',
}: NotificationHoverProps) {
  const [_postPreview] = useState<PostPreview | null>(null);

  const { type, actor } = notification;
  const isFollowNotification = type === 'follow';

  if (!isVisible) return null;

  // For follow notifications, delegate to ProfileHover
  if (isFollowNotification) {
    const profileData: ProfileHoverData = {
      did: actor.did,
      handle: actor.handle,
      displayName: actor.displayName,
      avatar: actor.avatar,
      description: actor.description,
      profileUrl: actor.profileUrl,
    };
    return (
      <ProfileHover
        profile={profileData}
        isVisible={isVisible}
        style={style}
        className={className}
      />
    );
  }

  // For post-related notifications, show action header with stub content
  return (
    <div
      className={`
        absolute z-50
        bg-[var(--memphis-navy)] border-2 border-[var(--memphis-cyan)]
        rounded-xl p-4 shadow-lg
        min-w-[300px] max-w-[400px] max-h-[400px] overflow-y-auto
        animate-fade-in
        ${className}
      `}
      style={style}
      role="tooltip"
      aria-label={`${actor.displayName || actor.handle} ${getActionVerb(type)} your post`}
    >
      {/* Action header: who did what */}
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-white/10">
        {/* Actor avatar (small) */}
        {actor.avatar ? (
          <img
            src={actor.avatar}
            alt=""
            className="w-8 h-8 rounded-full border border-[var(--memphis-pink)]"
          />
        ) : (
          <div className="w-8 h-8 rounded-full border border-[var(--memphis-pink)] bg-[var(--memphis-cyan)] flex items-center justify-center">
            <span className="text-sm font-bold text-white">
              {actor.handle.charAt(0).toUpperCase()}
            </span>
          </div>
        )}

        {/* Action text */}
        <p className="text-sm flex-1">
          <span className="font-medium text-white">
            {actor.displayName || `@${actor.handle}`}
          </span>
          <span className={`ml-1 ${getTypeColorClass(type)}`}>
            {getActionVerb(type)}
          </span>
        </p>
      </div>

      {/* Stub content — post fetching not yet implemented */}
      <div className="space-y-2">
        <p className="text-sm text-white/50 italic">Post preview not yet available</p>
      </div>
    </div>
  );
}
