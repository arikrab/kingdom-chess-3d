/**
 * Matchmaking queue math — pure and DOM-free so it runs on the server (and can
 * be reused by the client for a queue-status preview).
 *
 * Agreed rules:
 * - A player searches within ±75 Elo first.
 * - Every 8 seconds the search band widens by another 50 Elo.
 * - The band is capped at ±400.
 * - Two players match when the rating gap fits **both** players' current bands
 *   (a pair needs mutual consent of their widened windows).
 */

export interface QueueEntry {
  readonly userId: string;
  readonly elo: number;
  /** Epoch ms when the player joined the queue. */
  readonly joinedAt: number;
}

export interface MatchmakingConfig {
  readonly initialBand: number;
  readonly bandStep: number;
  readonly widenEveryMs: number;
  readonly maxBand: number;
}

export const DEFAULT_MATCHMAKING: MatchmakingConfig = {
  initialBand: 75,
  bandStep: 50,
  widenEveryMs: 8_000,
  maxBand: 400,
};

export interface MatchCandidate {
  readonly first: QueueEntry;
  readonly second: QueueEntry;
}

/** Current ±Elo search band after waiting `waitedMs`. */
export function bandFor(waitedMs: number, config: MatchmakingConfig = DEFAULT_MATCHMAKING): number {
  const steps = Math.floor(Math.max(0, waitedMs) / config.widenEveryMs);
  return Math.min(config.maxBand, config.initialBand + steps * config.bandStep);
}

/**
 * Pick the best pair to match right now: the longest-waiting player first, then
 * the closest-rated opponent that fits both players' bands.
 */
export function findMatch(
  queue: readonly QueueEntry[],
  now: number,
  config: MatchmakingConfig = DEFAULT_MATCHMAKING,
): MatchCandidate | null {
  const ordered = [...queue].sort((a, b) => a.joinedAt - b.joinedAt);
  for (let i = 0; i < ordered.length; i += 1) {
    const first = ordered[i];
    if (!first) continue;
    const firstBand = bandFor(now - first.joinedAt, config);
    let best: QueueEntry | null = null;
    let bestGap = Number.POSITIVE_INFINITY;
    for (let j = i + 1; j < ordered.length; j += 1) {
      const second = ordered[j];
      if (!second) continue;
      const gap = Math.abs(first.elo - second.elo);
      const secondBand = bandFor(now - second.joinedAt, config);
      if (gap <= Math.min(firstBand, secondBand) && gap < bestGap) {
        best = second;
        bestGap = gap;
      }
    }
    if (best) return { first, second: best };
  }
  return null;
}
