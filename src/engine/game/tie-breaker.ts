import type { TieBreakerMode } from './types';

export type TieBreakerResult = 'WHITE_WINS' | 'BLACK_WINS' | 'DRAW' | 'UNDECIDED';

export interface TieBreakerInput {
  readonly mode: TieBreakerMode;
  readonly whiteScore: number;
  readonly blackScore: number;
  /** Kings each side still has on the board. */
  readonly whiteKings: number;
  readonly blackKings: number;
}

/**
 * Decide the 3-3 tie-breaker outcome.
 *
 * Returns UNDECIDED when the tie has not been reached, or when sudden death
 * must still be played out (the caller then ends the game on the next relevant
 * King capture). A player with zero Kings at the moment 3-3 is reached loses
 * immediately; if both are at zero it is a draw.
 */
export function resolveTieBreaker(input: TieBreakerInput): TieBreakerResult {
  if (input.whiteScore !== 3 || input.blackScore !== 3) return 'UNDECIDED';
  if (input.mode === 'DRAW') return 'DRAW';

  if (input.whiteKings === 0 && input.blackKings === 0) return 'DRAW';
  if (input.whiteKings === 0) return 'BLACK_WINS';
  if (input.blackKings === 0) return 'WHITE_WINS';

  return 'UNDECIDED';
}
