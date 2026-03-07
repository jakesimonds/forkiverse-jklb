/**
 * useBeginning - State machine hook for the Beginning flow.
 *
 * Fetches Mastodon notifications on mount (when authenticated),
 * groups them by type, and drives the Beginning stage sequence.
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { markNotificationsAsSeen, fetchAndTransformNotifications } from '../lib/notifications';

// ── Types ───────────────────────────────────────────────────────────

export type BeginningStage =
  | 'tutorialNav'
  | 'unactionable'
  | 'follower'
  | 'tutorialActions'
  | 'quotePost'
  | 'reply'
  | 'mention'
  | 'done';

export interface NotificationActor {
  did: string;
  handle: string;
  displayName?: string;
  avatar?: string;
  description?: string;
  banner?: string;
  profileUrl?: string;
}

export interface BeginningNotification {
  type: 'like' | 'repost' | 'follow' | 'quote' | 'reply' | 'mention';
  actor: NotificationActor;
  timestamp: string;
  isNew: boolean;
  reasonSubject?: string;
  uri?: string;
}

export interface NotificationsByType {
  unactionable: UnactionableGroup[];
  unactionableSlides: UnactionableSlide[];
  followers: BeginningNotification[];
  quotePosts: BeginningNotification[];
  replies: BeginningNotification[];
  mentions: BeginningNotification[];
}

export interface UnactionableGroup {
  postUri: string;
  likers: NotificationActor[];
  boosters: NotificationActor[];
}

export interface UnactionableSlide {
  type: 'like' | 'boost';
  items: Array<{
    postUri: string;
    actors: NotificationActor[];
  }>;
}

export interface BeginningState {
  stage: BeginningStage;
  currentIndex: number;
  items: NotificationsByType;
  isLoading: boolean;
  passedStages: BeginningStage[];
}

export interface SectionAvatars {
  stage: BeginningStage;
  actors: NotificationActor[];
}

export interface UseBeginningParams {
  isAuthenticated: boolean;
  tutorialEnabled?: boolean;
  accessToken?: string;
  onRawNotifications?: (notifications: import('../lib/mastodon-types').MastodonNotification[]) => void;
}

export interface UseBeginningReturn {
  state: BeginningState;
  advance: () => void;
  goBack: () => void;
  isDone: boolean;
  showedActionsTutorial: boolean;
  sectionAvatarMap: SectionAvatars[];
}

// ── Stage ordering ──────────────────────────────────────────────────

function buildStageSequence(
  items: NotificationsByType,
  tutorialEnabled: boolean,
): BeginningStage[] {
  const stages: BeginningStage[] = [];

  if (tutorialEnabled) {
    stages.push('tutorialNav');
  }

  if (items.unactionableSlides.length > 0) {
    stages.push('unactionable');
  }

  if (items.followers.length > 0) {
    stages.push('follower');
  }

  const hasActionable = items.quotePosts.length > 0 || items.replies.length > 0 || items.mentions.length > 0;
  if (tutorialEnabled && hasActionable) {
    stages.push('tutorialActions');
  }

  if (items.quotePosts.length > 0) {
    stages.push('quotePost');
  }

  if (items.replies.length > 0) {
    stages.push('reply');
  }

  if (items.mentions.length > 0) {
    stages.push('mention');
  }

  stages.push('done');
  return stages;
}

function getStageItemCount(stage: BeginningStage, items: NotificationsByType): number {
  switch (stage) {
    case 'unactionable':
      return items.unactionableSlides.length;
    case 'follower':
      return items.followers.length;
    case 'quotePost':
      return items.quotePosts.length;
    case 'reply':
      return items.replies.length;
    case 'mention':
      return items.mentions.length;
    default:
      return 1;
  }
}

// ── Section → avatar mapping ─────────────────────────────────────

function buildSectionAvatarMap(items: NotificationsByType): SectionAvatars[] {
  const map: SectionAvatars[] = [];

  const unactionableActors = new Map<string, NotificationActor>();
  for (const group of items.unactionable) {
    for (const actor of group.likers) {
      unactionableActors.set(actor.did, actor);
    }
    for (const actor of group.boosters) {
      unactionableActors.set(actor.did, actor);
    }
  }
  if (unactionableActors.size > 0) {
    map.push({ stage: 'unactionable', actors: [...unactionableActors.values()] });
  }

  if (items.followers.length > 0) {
    map.push({ stage: 'follower', actors: items.followers.map(f => f.actor) });
  }

  for (const [stage, notifs] of [
    ['quotePost', items.quotePosts],
    ['reply', items.replies],
    ['mention', items.mentions],
  ] as const) {
    if (notifs.length > 0) {
      const actors = notifs.map(n => n.actor);
      map.push({ stage, actors });
    }
  }

  return map;
}

// ── Hook ────────────────────────────────────────────────────────────

const EMPTY_ITEMS: NotificationsByType = {
  unactionable: [],
  unactionableSlides: [],
  followers: [],
  quotePosts: [],
  replies: [],
  mentions: [],
};

export function useBeginning({
  isAuthenticated,
  tutorialEnabled = true,
  accessToken,
  onRawNotifications,
}: UseBeginningParams): UseBeginningReturn {
  // In read-only mode (unauthenticated), skip Beginning entirely — go straight to 'done'
  // so the app transitions to Middle immediately.
  const skipBeginning = !isAuthenticated;

  const [state, setState] = useState<BeginningState>(() => {
    if (skipBeginning) {
      return {
        stage: 'done' as BeginningStage,
        currentIndex: 0,
        items: EMPTY_ITEMS,
        isLoading: false,
        passedStages: [],
      };
    }
    return {
      stage: 'tutorialNav' as BeginningStage,
      currentIndex: 0,
      items: EMPTY_ITEMS,
      isLoading: true,
      passedStages: [],
    };
  });

  const stageSequenceRef = useRef<BeginningStage[]>([]);

  // Initialize stage sequence for unauthenticated, or fetch notifications for authenticated
  useEffect(() => {
    if (skipBeginning) {
      stageSequenceRef.current = ['done'];
      setState(prev => ({
        ...prev,
        stage: 'done',
        currentIndex: 0,
        isLoading: false,
      }));
      return;
    }

    if (!accessToken) {
      // Authenticated but no token yet — stay loading
      return;
    }

    let cancelled = false;

    setState(prev => ({ ...prev, isLoading: true }));

    fetchAndTransformNotifications(accessToken)
      .then(result => {
        if (cancelled) return;

        const items = result.byType;
        const sequence = buildStageSequence(items, tutorialEnabled);
        stageSequenceRef.current = sequence;

        setState({
          stage: sequence[0],
          currentIndex: 0,
          items,
          isLoading: false,
          passedStages: [],
        });

        // Expose raw notifications for chorus population
        if (onRawNotifications && result.raw.length > 0) {
          onRawNotifications(result.raw);
        }
      })
      .catch(err => {
        if (cancelled) return;
        console.error('Failed to fetch notifications for Beginning flow:', err);

        // On error, proceed with empty notifications so the flow doesn't get stuck
        const sequence = buildStageSequence(EMPTY_ITEMS, tutorialEnabled);
        stageSequenceRef.current = sequence;

        setState({
          stage: sequence[0],
          currentIndex: 0,
          items: EMPTY_ITEMS,
          isLoading: false,
          passedStages: [],
        });
      });

    return () => {
      cancelled = true;
    };
  }, [tutorialEnabled, skipBeginning, accessToken]);

  // Mark notifications as seen when Beginning flow completes
  useEffect(() => {
    if (state.stage === 'done') {
      markNotificationsAsSeen();
    }
  }, [state.stage]);

  const advance = useCallback(() => {
    setState(prev => {
      if (prev.stage === 'done') return prev;

      const sequence = stageSequenceRef.current;
      const stageIdx = sequence.indexOf(prev.stage);
      if (stageIdx === -1) return prev;

      const itemCount = getStageItemCount(prev.stage, prev.items);

      if (prev.currentIndex < itemCount - 1) {
        return { ...prev, currentIndex: prev.currentIndex + 1 };
      }

      const nextStageIdx = stageIdx + 1;
      if (nextStageIdx >= sequence.length) return prev;

      return {
        ...prev,
        stage: sequence[nextStageIdx],
        currentIndex: 0,
        passedStages: prev.passedStages.includes(prev.stage)
          ? prev.passedStages
          : [...prev.passedStages, prev.stage],
      };
    });
  }, []);

  const goBack = useCallback(() => {
    setState(prev => {
      const sequence = stageSequenceRef.current;
      const stageIdx = sequence.indexOf(prev.stage);
      if (stageIdx === -1) return prev;

      if (prev.currentIndex > 0) {
        return { ...prev, currentIndex: prev.currentIndex - 1 };
      }

      const prevStageIdx = stageIdx - 1;
      if (prevStageIdx < 0) return prev;

      const prevStage = sequence[prevStageIdx];
      const prevItemCount = getStageItemCount(prevStage, prev.items);

      return {
        ...prev,
        stage: prevStage,
        currentIndex: prevItemCount - 1,
      };
    });
  }, []);

  const showedActionsTutorial = stageSequenceRef.current.includes('tutorialActions');
  const sectionAvatarMap = useMemo(() => buildSectionAvatarMap(state.items), [state.items]);

  return {
    state,
    advance,
    goBack,
    isDone: state.stage === 'done',
    showedActionsTutorial,
    sectionAvatarMap,
  };
}
