import { Flashcard, FSRSRating } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

// FSRS-4.5 inspired default parameters calibrated for medical active recall
const INITIAL_STABILITY: Record<FSRSRating, number> = {
  1: 0.01, // ~14 min (Again)
  2: 0.5,  // 12 hours (Hard)
  3: 1.5,  // 1.5 days (Good)
  4: 4.0,  // 4 days (Easy)
};

const INITIAL_DIFFICULTY: Record<FSRSRating, number> = {
  1: 7.4,
  2: 6.2,
  3: 5.0,
  4: 3.6,
};

export function createNewFlashcard(params: {
  topicId: string;
  documentId: string;
  topicTitle: string;
  front: string;
  back: string;
  sourcePage: number;
  sourceSection?: string;
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  canonicalConceptId?: string;
  errorRecordId?: string;
  category: string;
  origin: 'error' | 'ai' | 'manual';
}): Flashcard {
  const now = Date.now();
  return {
    id: `fc_${now}_${Math.random().toString(36).slice(2, 7)}`,
    topicId: params.topicId,
    documentId: params.documentId,
    topicTitle: params.topicTitle,
    front: params.front,
    back: params.back,
    sourcePage: params.sourcePage,
    sourceSection: params.sourceSection,
    sourceVisualId: params.sourceVisualId,
    sourceVisualLabel: params.sourceVisualLabel,
    canonicalConceptId: params.canonicalConceptId,
    errorRecordId: params.errorRecordId,
    category: params.category,
    origin: params.origin,
    errorCount: params.origin === 'error' ? 1 : 0,
    stability: 0,
    difficulty: 5.0,
    reps: 0,
    lapses: 0,
    state: 'new',
    lastReview: null,
    nextReview: now, // Due immediately
    createdAt: now,
  };
}

export function getRetrievability(card: Flashcard, now = Date.now()): number {
  if (card.state === 'new' || !card.lastReview || card.stability <= 0) {
    return 0;
  }
  const elapsedDays = Math.max(0, (now - card.lastReview) / DAY_MS);
  // FSRS forgetting curve: R(t, S) = (1 + t / (9 * S))^(-1)
  return Math.pow(1 + elapsedDays / (9 * card.stability), -1);
}

export function scheduleFSRS(card: Flashcard, rating: FSRSRating, now = Date.now()): Flashcard {
  let nextStability = card.stability;
  let nextDifficulty = card.difficulty;
  let nextState = card.state;
  let nextLapses = card.lapses;
  let nextErrorCount = card.errorCount;
  let intervalMs = 10 * MINUTE_MS;

  if (card.state === 'new' || card.reps === 0) {
    nextStability = INITIAL_STABILITY[rating];
    nextDifficulty = INITIAL_DIFFICULTY[rating];
    if (rating === 1) {
      nextState = 'learning';
      nextLapses += 1;
      nextErrorCount += 1;
      intervalMs = 10 * MINUTE_MS;
    } else if (rating === 2) {
      nextState = 'learning';
      intervalMs = 12 * 60 * MINUTE_MS;
    } else if (rating === 3) {
      nextState = 'review';
      intervalMs = Math.round(nextStability * DAY_MS);
    } else {
      nextState = 'review';
      intervalMs = Math.round(nextStability * DAY_MS);
    }
  } else {
    const r = getRetrievability(card, now);
    // Update difficulty mean-reverted
    const deltaD = -0.65 * (rating - 3);
    nextDifficulty = Math.min(10, Math.max(1, Number((0.9 * (card.difficulty + deltaD) + 0.1 * 5.0).toFixed(2))));

    if (rating === 1) {
      // Lapse / forgotten
      nextLapses += 1;
      nextErrorCount += 1;
      nextState = 'relearning';
      nextStability = Math.max(0.2, Number((card.stability * 0.35).toFixed(2)));
      intervalMs = 10 * MINUTE_MS;
    } else {
      const hardPenalty = rating === 2 ? 0.8 : 1.0;
      const easyBonus = rating === 4 ? 1.35 : 1.0;
      const recallGain =
        1 +
        Math.exp(0.9) *
          (11 - nextDifficulty) *
          Math.pow(Math.max(0.2, card.stability), -0.2) *
          (Math.exp((1 - r) * 1.4) - 1) *
          hardPenalty *
          easyBonus;

      nextStability = Math.min(365, Math.max(0.5, Number((card.stability * recallGain).toFixed(2))));
      nextState = 'review';
      intervalMs = Math.max(12 * 60 * MINUTE_MS, Math.round(nextStability * DAY_MS));
    }
  }

  return {
    ...card,
    stability: nextStability,
    difficulty: nextDifficulty,
    reps: card.reps + 1,
    lapses: nextLapses,
    errorCount: nextErrorCount,
    state: nextState,
    lastReview: now,
    nextReview: now + intervalMs,
  };
}

export function previewIntervalLabel(card: Flashcard, rating: FSRSRating): string {
  const simulated = scheduleFSRS(card, rating);
  const diffMs = simulated.nextReview - Date.now();
  if (diffMs < 60 * MINUTE_MS) {
    return `${Math.max(1, Math.round(diffMs / MINUTE_MS))}m`;
  }
  if (diffMs < DAY_MS) {
    return `${Math.max(1, Math.round(diffMs / (60 * MINUTE_MS)))}h`;
  }
  const days = Math.round(diffMs / DAY_MS);
  if (days >= 30) {
    return `${(days / 30).toFixed(1)}mo`;
  }
  return `${days}d`;
}
