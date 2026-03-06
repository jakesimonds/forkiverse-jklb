// useUnreadNotifications - Hook to track unread notification state
// Polls Mastodon notifications API to detect new notifications after Beginning flow completes.

import { useState, useCallback, useEffect, useRef } from 'react';
import { fetchNotifications } from '../lib/mastodon-client';
import { getNotificationsSeenAt, markNotificationsAsSeen } from '../lib/notifications';

const POLL_INTERVAL_MS = 60_000; // Check every 60 seconds

export interface UseUnreadNotificationsParams {
  isAuthenticated: boolean;
  beginningComplete: boolean;
  accessToken?: string;
}

export interface UseUnreadNotificationsReturn {
  hasUnread: boolean;
  checkForUnread: () => Promise<void>;
  clearUnread: () => void;
}

export function useUnreadNotifications({
  isAuthenticated,
  beginningComplete,
  accessToken,
}: UseUnreadNotificationsParams): UseUnreadNotificationsReturn {
  const [hasUnread, setHasUnread] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const checkForUnread = useCallback(async () => {
    if (!isAuthenticated || !accessToken) return;

    const seenAt = getNotificationsSeenAt();
    try {
      // Fetch just 1 notification to check if anything new exists
      const notifications = await fetchNotifications(accessToken, {
        limit: 1,
        types: ['favourite', 'reblog', 'follow', 'mention', 'status'],
      });

      if (notifications.length === 0) {
        setHasUnread(false);
        return;
      }

      const newest = notifications[0];
      if (!seenAt) {
        // Never viewed — any notification is unread
        setHasUnread(true);
        return;
      }

      const newestTime = new Date(newest.created_at).getTime();
      const seenTime = new Date(seenAt).getTime();
      setHasUnread(newestTime > seenTime);
    } catch (error) {
      console.error('Failed to check for unread notifications:', error);
    }
  }, [isAuthenticated, accessToken]);

  const clearUnread = useCallback(() => {
    markNotificationsAsSeen();
    setHasUnread(false);
  }, []);

  // Start polling after Beginning flow completes
  useEffect(() => {
    if (!beginningComplete || !isAuthenticated || !accessToken) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    // Initial check
    checkForUnread();

    // Poll periodically
    intervalRef.current = setInterval(checkForUnread, POLL_INTERVAL_MS);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [beginningComplete, isAuthenticated, accessToken, checkForUnread]);

  return {
    hasUnread,
    checkForUnread,
    clearUnread,
  };
}
