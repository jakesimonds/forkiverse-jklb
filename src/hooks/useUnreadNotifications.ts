// useUnreadNotifications - Hook to track unread notification state
// Phase 0: AT Proto removed. Always returns 0 unread.
// Real Mastodon notifications in Phase 7 (TASK-46).

import { useState, useCallback } from 'react';

export interface UseUnreadNotificationsParams {
  isAuthenticated: boolean;
  beginningComplete: boolean;
}

export interface UseUnreadNotificationsReturn {
  hasUnread: boolean;
  checkForUnread: () => Promise<void>;
  clearUnread: () => void;
}

export function useUnreadNotifications({
  isAuthenticated: _isAuthenticated,
  beginningComplete: _beginningComplete,
}: UseUnreadNotificationsParams): UseUnreadNotificationsReturn {
  const [hasUnread] = useState(false);

  const checkForUnread = useCallback(async () => {
    // Phase 0 stub: no-op
  }, []);

  const clearUnread = useCallback(() => {
    // Phase 0 stub: no-op
  }, []);

  return {
    hasUnread,
    checkForUnread,
    clearUnread,
  };
}
