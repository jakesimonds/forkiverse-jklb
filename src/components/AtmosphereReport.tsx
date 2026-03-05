/**
 * AtmosphereReport - Stubbed for Forkiverse port
 *
 * The Atmosphere Report was an AT Protocol feature (PDS record scanning).
 * It may be reimagined for Mastodon in the future.
 */

import { useEffect, useCallback } from 'react';
import type { AtmosphereRecord } from '../hooks/useAtmosphereReport';

interface AtmosphereReportProps {
  cachedRecords: AtmosphereRecord[];
  isScanning: boolean;
  progress: { current: number; total: number };
  onClose: () => void;
}

export function AtmosphereReport({
  onClose,
}: AtmosphereReportProps) {
  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Delete' || event.key === 'j') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onClose();
      }
    },
    [onClose]
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [handleKeyDown]);

  return (
    <article className="bg-[var(--memphis-bg)] flex flex-col h-full overflow-hidden">
      <header className="flex items-center justify-between px-4 py-2 flex-shrink-0">
        <span className="text-sm font-mono text-[var(--memphis-cyan)] font-bold">
          Atmosphere Report
        </span>
        <button
          onClick={onClose}
          className="px-3 py-1 flex items-center gap-2 rounded-full text-white/50 hover:text-white hover:bg-white/10 transition-colors text-sm"
          aria-label="Close"
          title="Close (J / ESC)"
        >
          <span className="text-[var(--memphis-text-muted)]">press</span>
          <span className="font-mono text-[var(--memphis-pink)] font-bold">j</span>
          <span className="text-[var(--memphis-text-muted)]">to continue</span>
        </button>
      </header>
      <div className="flex-1 flex items-center justify-center">
        <div className="text-[var(--memphis-text-muted)] text-lg">
          Atmosphere Report not available in Forkiverse yet
        </div>
      </div>
    </article>
  );
}
