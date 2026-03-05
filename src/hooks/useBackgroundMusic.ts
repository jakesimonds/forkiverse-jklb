// useBackgroundMusic hook - Manages background audio playback
// Phase 0: AT Proto PDS music fetch removed. Audio playback logic kept.
// Tracks array will be empty until a new music source is wired in.

import { useState, useEffect, useRef, useCallback } from 'react';
import type { MusicSettings } from '../types';

/** A resolved track with playable audio URL */
export interface MusicTrack {
  uri: string;
  title: string;
  artist?: string;
  audioUrl: string;
}

/** Module-level audio element — persists across re-renders */
let audioElement: HTMLAudioElement | null = null;

function getAudioElement(): HTMLAudioElement {
  if (!audioElement) {
    audioElement = new Audio();
    audioElement.loop = true;
  }
  return audioElement;
}

export interface UseBackgroundMusicParams {
  did: string | null;
  isAuthenticated: boolean;
  musicSettings: MusicSettings;
  appPhase: 'beginning' | 'middle' | 'end';
}

export interface UseBackgroundMusicReturn {
  tracks: MusicTrack[];
  isLoadingTracks: boolean;
}

export function useBackgroundMusic({
  did: _did,
  isAuthenticated,
  musicSettings,
  appPhase,
}: UseBackgroundMusicParams): UseBackgroundMusicReturn {
  const [tracks] = useState<MusicTrack[]>([]);
  const [isLoadingTracks] = useState(false);

  const wasPlayingBeforePauseRef = useRef(false);
  const currentAudioUrlRef = useRef<string | null>(null);
  const pendingPlayRef = useRef(false);

  // Stop audio on logout
  useEffect(() => {
    if (!isAuthenticated) {
      const audio = getAudioElement();
      audio.pause();
      audio.src = '';
      currentAudioUrlRef.current = null;
      pendingPlayRef.current = false;
    }
  }, [isAuthenticated]);

  // Play/pause based on settings + phase
  useEffect(() => {
    const audio = getAudioElement();
    const trackUri = musicSettings.enabled ? musicSettings[appPhase] : null;

    if (!trackUri) {
      audio.pause();
      currentAudioUrlRef.current = null;
      return;
    }

    const track = tracks.find((t) => t.uri === trackUri);
    if (!track) return;

    if (currentAudioUrlRef.current !== track.audioUrl) {
      audio.src = track.audioUrl;
      currentAudioUrlRef.current = track.audioUrl;
    }

    audio.play().catch(() => {
      pendingPlayRef.current = true;
    });
  }, [musicSettings.enabled, musicSettings.beginning, musicSettings.middle, musicSettings.end, appPhase, tracks]);

  // Retry playback on user interaction (autoplay policy)
  useEffect(() => {
    function onInteraction() {
      if (!pendingPlayRef.current) return;
      const audio = getAudioElement();
      if (audio.src && audio.paused) {
        audio.play().then(() => {
          pendingPlayRef.current = false;
          document.removeEventListener('click', onInteraction);
          document.removeEventListener('keydown', onInteraction);
        }).catch(() => {
          // Still blocked
        });
      }
    }

    document.addEventListener('click', onInteraction);
    document.addEventListener('keydown', onInteraction);

    return () => {
      document.removeEventListener('click', onInteraction);
      document.removeEventListener('keydown', onInteraction);
    };
  }, []);

  // Video pause/resume events
  const handleMusicPause = useCallback(() => {
    const audio = getAudioElement();
    wasPlayingBeforePauseRef.current = !audio.paused;
    if (!audio.paused) {
      audio.pause();
    }
  }, []);

  const handleMusicResume = useCallback(() => {
    if (wasPlayingBeforePauseRef.current) {
      const audio = getAudioElement();
      audio.play().catch((err) => {
        console.warn('[background-music] Resume blocked:', err);
      });
      wasPlayingBeforePauseRef.current = false;
    }
  }, []);

  useEffect(() => {
    document.addEventListener('backgroundMusicPause', handleMusicPause);
    document.addEventListener('backgroundMusicResume', handleMusicResume);

    return () => {
      document.removeEventListener('backgroundMusicPause', handleMusicPause);
      document.removeEventListener('backgroundMusicResume', handleMusicResume);
    };
  }, [handleMusicPause, handleMusicResume]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      const audio = getAudioElement();
      audio.pause();
      currentAudioUrlRef.current = null;
    };
  }, []);

  return {
    tracks,
    isLoadingTracks,
  };
}
