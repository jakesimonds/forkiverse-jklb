/**
 * NewFollowerCard - Displays a new follower notification in the Beginning flow.
 *
 * Matches the BeginningPostCard pattern:
 * - Tiled cover photo as full-stage background
 * - Big colorful "New Follower" header
 * - Profile card with colored outline and solid background
 *
 * Registers f/v action handlers via setBeginningActions for centralized keybinding routing.
 * Navigation (j/k) is handled by useKeybindings in App.tsx.
 *
 * Phase 0: Profile fetching stubbed. Real Mastodon fetching in Phase 7.
 */

import { useState, useEffect, useCallback } from 'react';
import type { BeginningNotification } from '../../hooks/useBeginning';
import { toggleFollow } from '../../lib/actions';
import { PROFILE_PIC_SIZE } from '../../lib/flags';
import { getPhaseBackground } from '../../lib/themeConfig';

interface NewFollowerCardProps {
  follower: BeginningNotification;
  index: number;
  total: number;
  /** Access token for authenticated actions */
  accessToken?: string;
  /** Register action handlers with parent for centralized keybinding routing */
  setBeginningActions?: (actions: {
    like?: () => void;
    boost?: () => void;
    follow?: () => void;
    viewOnNative?: () => void;
  } | null) => void;
}

interface FollowerProfile {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  banner?: string;
  description?: string;
  followersCount: number;
  followsCount: number;
  isFollowing: boolean;
  followUri?: string;
}

export function NewFollowerCard({ follower, index, total, accessToken, setBeginningActions }: NewFollowerCardProps) {
  const [profile, setProfile] = useState<FollowerProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFollowPending, setIsFollowPending] = useState(false);

  // Use basic info from notification — no fetch in Phase 0
  useEffect(() => {
    setProfile({
      did: follower.actor.did,
      handle: follower.actor.handle,
      displayName: follower.actor.displayName,
      avatar: follower.actor.avatar,
      description: undefined,
      followersCount: 0,
      followsCount: 0,
      isFollowing: false,
    });
    setIsLoading(false);
  }, [follower.actor.did, follower.actor.handle, follower.actor.displayName, follower.actor.avatar]);

  const handleFollow = useCallback(async () => {
    if (!profile || isFollowPending) return;

    setIsFollowPending(true);
    const originalFollowing = profile.isFollowing;
    const originalUri = profile.followUri;

    setProfile(prev => prev ? {
      ...prev,
      isFollowing: !prev.isFollowing,
      followUri: prev.isFollowing ? undefined : 'pending',
    } : prev);

    const result = await toggleFollow(accessToken!, profile.did, profile.followUri);

    if (result.success) {
      setProfile(prev => prev ? {
        ...prev,
        isFollowing: result.isFollowing,
        followUri: result.followUri,
      } : prev);
    } else {
      setProfile(prev => prev ? {
        ...prev,
        isFollowing: originalFollowing,
        followUri: originalUri,
      } : prev);
    }

    setIsFollowPending(false);
  }, [profile, isFollowPending]);

  const handleViewProfile = useCallback(() => {
    // Will use Mastodon profile URL in Phase 7
  }, []);

  // Register action handlers with parent for centralized keybinding routing
  useEffect(() => {
    setBeginningActions?.({ follow: handleFollow, viewOnNative: handleViewProfile });
    return () => setBeginningActions?.(null);
  }, [handleFollow, handleViewProfile, setBeginningActions]);

  const displayName = profile?.displayName || follower.actor.displayName || follower.actor.handle;
  const handle = profile?.handle || follower.actor.handle;
  const avatarUrl = profile?.avatar || follower.actor.avatar;
  if (isLoading) {
    return (
      <div className="relative flex flex-col h-full w-full overflow-hidden">
        <div className="text-center pt-6 pb-2 relative z-10">
          <span className="text-sm text-[var(--memphis-text-muted)]">
            <kbd className="px-1.5 py-0.5 rounded border border-[var(--memphis-pink)] text-[var(--memphis-pink)] text-xs">
              j
            </kbd>
            {' '}to continue
          </span>
          <h2 className="text-3xl font-bold tracking-tight mt-1" style={{ color: 'var(--memphis-cyan)' }}>
            new follower alert
          </h2>
          {total > 1 && (
            <p className="text-xs text-[var(--memphis-text-muted)] mt-1">
              {index + 1} of {total}
            </p>
          )}
        </div>
        <div className="flex-1 flex items-center justify-center relative z-10">
          <div className="text-[var(--memphis-text-muted)] text-sm italic">loading profile...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col h-full w-full overflow-hidden">
      {/* Big colorful header (z-10) */}
      <div className="text-center pt-6 pb-2 relative z-10">
        <span className="text-sm text-[var(--memphis-text-muted)]">
          <kbd className="px-1.5 py-0.5 rounded border border-[var(--memphis-pink)] text-[var(--memphis-pink)] text-xs">
            j
          </kbd>
          {' '}to continue
        </span>
        <h2 className="text-3xl font-bold tracking-tight mt-1" style={{ color: 'var(--memphis-cyan)' }}>
          new follower alert
        </h2>
        {total > 1 && (
          <p className="text-xs text-[var(--memphis-text-muted)] mt-1">
            {index + 1} of {total}
          </p>
        )}
      </div>

      {/* Card with colored outline (z-10, solid bg) */}
      <div className="flex-1 relative z-10 overflow-auto">
        <article
          className="rounded-lg border-2 border-[var(--memphis-cyan)] shadow-lg shadow-[var(--memphis-cyan)]/20 flex w-full"
          style={{ background: getPhaseBackground('beginning'), borderRadius: '0.5rem' }}
        >
          {/* Avatar sidebar */}
          <div className="flex-shrink-0 border-r border-white/10 relative overflow-hidden">
            <div
              className="relative block p-3"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="rounded-none border-4 border-[var(--memphis-cyan)]/50"
                  style={{ width: PROFILE_PIC_SIZE, height: PROFILE_PIC_SIZE }}
                  loading="lazy"
                />
              ) : (
                <div
                  className="rounded-none border-4 border-[var(--memphis-cyan)]/50 bg-white/10 flex items-center justify-center"
                  style={{ width: PROFILE_PIC_SIZE, height: PROFILE_PIC_SIZE }}
                >
                  <span className="text-white/50 text-6xl">
                    {handle.charAt(0).toUpperCase()}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Main content column */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* Header — name, handle, actions, arrows */}
            <header className="flex items-start gap-3 px-2 sm:px-3 pt-1.5 pb-1 border-b border-white/10 flex-shrink-0">
              <div className="flex-1 min-w-0 flex items-start gap-2">
                {/* Text stack */}
                <div className="flex flex-col min-w-0">
                  <span className="text-sm sm:text-base font-medium truncate leading-tight">
                    {displayName}
                  </span>
                  <span
                    className="text-xs text-[var(--memphis-cyan)] truncate leading-tight"
                  >
                    @{handle}
                  </span>
                </div>

                {/* Action buttons + arrows — pushed right */}
                <div className="flex items-center gap-3 ml-auto flex-shrink-0">
                  <button
                    type="button"
                    onClick={handleFollow}
                    disabled={isFollowPending}
                    className={`flex items-center gap-0.5 text-xs transition-colors cursor-pointer hover:opacity-80 ${
                      profile?.isFollowing
                        ? 'text-[var(--memphis-cyan)]'
                        : 'text-white/40 hover:text-[var(--memphis-cyan)]'
                    }`}
                    title={profile?.isFollowing ? 'Unfollow (f)' : 'Follow (f)'}
                  >
                    <span>{profile?.isFollowing ? '✓' : '+'}</span>
                    <span className="font-mono opacity-60">f</span>
                  </button>

                  <span
                    className="flex items-center gap-0.5 text-xs text-white/40 transition-colors cursor-pointer"
                    title="View profile (v)"
                  >
                    <span>↗</span>
                    <span className="font-mono opacity-60">v</span>
                  </span>

                </div>
              </div>
            </header>

            {/* Bio + stats content */}
            <div className="p-2 sm:p-3 flex-1 min-h-0 flex flex-col">
              {profile?.description && (
                <p className="text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed">
                  {profile.description}
                </p>
              )}

            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
