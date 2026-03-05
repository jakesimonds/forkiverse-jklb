/**
 * useBeginning - State machine hook for the Beginning flow.
 *
 * Phase 0: AT Proto notification fetch removed. All notification data is empty.
 * Keeps the full stage sequencing logic so the flow structure is preserved.
 * Real Mastodon notifications wired in Phase 7 (TASK-45).
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { markNotificationsAsSeen } from '../lib/notifications';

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
}: UseBeginningParams): UseBeginningReturn {
  // In read-only mode (unauthenticated), skip Beginning entirely — go straight to 'done'
  // so the app transitions to Middle immediately. Real notifications added in Phase 7.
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
    const sequence = buildStageSequence(EMPTY_ITEMS, tutorialEnabled);
    return {
      stage: sequence[0],
      currentIndex: 0,
      items: EMPTY_ITEMS,
      isLoading: false,
      passedStages: [],
    };
  });

  const stageSequenceRef = useRef<BeginningStage[]>([]);

  // Initialize stage sequence
  useEffect(() => {
    if (skipBeginning) {
      stageSequenceRef.current = ['done'];
      setState(prev => ({
        ...prev,
        stage: 'done',
        currentIndex: 0,
      }));
      return;
    }
    const sequence = buildStageSequence(EMPTY_ITEMS, tutorialEnabled);
    stageSequenceRef.current = sequence;
    setState(prev => ({
      ...prev,
      stage: sequence[0],
      currentIndex: 0,
    }));
  }, [tutorialEnabled, skipBeginning]);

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
