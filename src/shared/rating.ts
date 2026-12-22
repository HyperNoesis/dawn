/**
 * Pairwise Elo-style placement rating system (PDF Section 14.2.1).
 * Uses simultaneous pre-match ratings and provisional K factor for the first 10 ranked matches.
 */

export interface RatingParticipant {
  userId: string;
  rating: number;
  rankedMatchesPlayed: number;
  status: 'finished' | 'dnf' | 'abandoned';
  finishTick: number | null;
  lastCheckpointOrder: number;
  /** Tie-break hint if finishTick matches or both DNF at same checkpoint */
  lastCheckpointSplitMs: number;
}

export interface RatingUpdate {
  userId: string;
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  placement: number;
  kFactor: number;
}

const MAX_DELTA_CLAMP = 48;
const MIN_RATING = 100;

export function orderRaceParticipants(participants: RatingParticipant[]): RatingParticipant[] {
  return [...participants].sort((a, b) => {
    const aFin = a.status === 'finished' && a.finishTick !== null;
    const bFin = b.status === 'finished' && b.finishTick !== null;
    if (aFin && !bFin) return -1;
    if (!aFin && bFin) return 1;
    if (aFin && bFin) {
      if (a.finishTick !== b.finishTick) {
        return a.finishTick! - b.finishTick!;
      }
      return a.lastCheckpointSplitMs - b.lastCheckpointSplitMs;
    }
    // Both non-finishers: higher checkpoint order places ahead
    if (a.lastCheckpointOrder !== b.lastCheckpointOrder) {
      return b.lastCheckpointOrder - a.lastCheckpointOrder;
    }
    return a.lastCheckpointSplitMs - b.lastCheckpointSplitMs;
  });
}

function compareOutcome(a: RatingParticipant, b: RatingParticipant): number {
  const aFin = a.status === 'finished' && a.finishTick !== null;
  const bFin = b.status === 'finished' && b.finishTick !== null;
  if (aFin && !bFin) return 1;
  if (!aFin && bFin) return 0;
  if (aFin && bFin) {
    if (a.finishTick! < b.finishTick!) return 1;
    if (a.finishTick! > b.finishTick!) return 0;
    return 0.5;
  }
  if (a.lastCheckpointOrder > b.lastCheckpointOrder) return 1;
  if (a.lastCheckpointOrder < b.lastCheckpointOrder) return 0;
  return 0.5;
}

export function computePairwiseRatings(participants: RatingParticipant[]): RatingUpdate[] {
  const ordered = orderRaceParticipants(participants);
  const n = ordered.length;
  if (n === 0) return [];
  if (n === 1) {
    const only = ordered[0];
    return [
      {
        userId: only.userId,
        ratingBefore: only.rating,
        ratingAfter: only.rating,
        ratingDelta: 0,
        placement: 1,
        kFactor: only.rankedMatchesPlayed < 10 ? 32 : 20,
      },
    ];
  }

  return ordered.map((pi, idx) => {
    const k = pi.rankedMatchesPlayed < 10 ? 32 : 20;
    let sumDiff = 0;

    for (let j = 0; j < n; j++) {
      if (idx === j) continue;
      const pj = ordered[j];
      const expected = 1 / (1 + Math.pow(10, (pj.rating - pi.rating) / 400));
      const actual = compareOutcome(pi, pj);
      sumDiff += actual - expected;
    }

    const rawDelta = Math.round((k / (n - 1)) * sumDiff);
    const clampedDelta = Math.max(-MAX_DELTA_CLAMP, Math.min(MAX_DELTA_CLAMP, rawDelta));
    const ratingAfter = Math.max(MIN_RATING, pi.rating + clampedDelta);

    return {
      userId: pi.userId,
      ratingBefore: pi.rating,
      ratingAfter,
      ratingDelta: ratingAfter - pi.rating,
      placement: idx + 1,
      kFactor: k,
    };
  });
}
