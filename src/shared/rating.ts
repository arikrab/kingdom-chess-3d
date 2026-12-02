/**
 * Elo rating for Kingdoms online games.
 *
 * Pure and dependency-free so it runs identically on the client (for
 * display/prediction) and on the authoritative server. Keep this file
 * DOM-free — it is covered by the engine tsconfig.
 *
 * Agreed rules:
 * - New players start at 800 Elo.
 * - Base swing is 7 points.
 * - The first 75 Elo of difference between the players is "free" (no change
 *   to the base swing).
 * - Every further full 50 Elo of difference adds 1 point, up to 5 escalation
 *   levels (so the swing is between 2 and 12 points).
 * - The favourite (higher-rated player) wins/loses less; the underdog wins/
 *   loses more. The two deltas are always exact opposites (zero-sum).
 */

export const STARTING_ELO = 800;
export const BASE_SWING = 7;
/** Rating difference that does not change the base swing. */
export const FREE_BAND = 75;
/** Each extra 50 Elo of difference adds one escalation level. */
export const ESCALATION_STEP = 50;
export const MAX_ESCALATION = 5;

export interface RatingDeltas {
  readonly winnerDelta: number;
  readonly loserDelta: number;
}

export interface RatingUpdate extends RatingDeltas {
  readonly winnerElo: number;
  readonly loserElo: number;
}

/** Escalation level (0–5) for a rating gap. */
export function escalationFor(gap: number): number {
  const magnitude = Math.abs(gap);
  if (magnitude <= FREE_BAND) return 0;
  return Math.min(MAX_ESCALATION, Math.floor((magnitude - FREE_BAND) / ESCALATION_STEP));
}

/** Elo change for a finished game, from the *pre-game* ratings. */
export function computeRatingDeltas(winnerElo: number, loserElo: number): RatingDeltas {
  const escalation = escalationFor(winnerElo - loserElo);
  // Equal ratings are treated as "favourite wins" → the plain base swing.
  const favouriteWon = winnerElo >= loserElo;
  const amount = favouriteWon ? BASE_SWING - escalation : BASE_SWING + escalation;
  return { winnerDelta: amount, loserDelta: -amount };
}

/** New ratings after a finished game, from the *pre-game* ratings. */
export function applyRating(winnerElo: number, loserElo: number): RatingUpdate {
  const deltas = computeRatingDeltas(winnerElo, loserElo);
  return {
    ...deltas,
    winnerElo: winnerElo + deltas.winnerDelta,
    loserElo: loserElo + deltas.loserDelta,
  };
}
