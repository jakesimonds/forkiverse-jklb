// useAtmosphereReport hook - Background pre-fetch of atmosphere data
// Phase 0: AT Proto PDS scanning removed. Returns empty.
// This feature is AT Proto-specific (PDS records). May be removed or reimagined for Mastodon.

import { useState, useCallback } from 'react';
import type { ChorusMember } from '../types';

export interface AtmosphereRecord {
  uri: string;
  collection: string;
  createdAt: string;
  record: unknown;
  authorHandle: string;
}

export interface UseAtmosphereReportParams {
  chorusMembers: ChorusMember[];
  isAuthenticated: boolean;
  hasFirstPost: boolean;
}

export interface UseAtmosphereReportReturn {
  records: AtmosphereRecord[];
  isScanning: boolean;
  progress: { current: number; total: number };
  rescan: () => void;
}

export function useAtmosphereReport({
  chorusMembers: _chorusMembers,
  isAuthenticated: _isAuthenticated,
  hasFirstPost: _hasFirstPost,
}: UseAtmosphereReportParams): UseAtmosphereReportReturn {
  const [records] = useState<AtmosphereRecord[]>([]);

  const rescan = useCallback(() => {
    // Phase 0 stub: no-op
  }, []);

  return {
    records,
    isScanning: false,
    progress: { current: 0, total: 0 },
    rescan,
  };
}
