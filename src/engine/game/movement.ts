import { stepCardinal } from '../cube/transitions';
import type { Direction, FaceId, Square } from '../types';
import type { GameConfig } from './config';
import type { GameState } from './types';

/**
 * One cardinal step. A step may cross a face edge ONLY when both the source and
 * target faces are in `config.interKingdomFaces` (the N/S/E/W belt). Top and
 * Bottom never cross. Returns null when the step is not allowed.
 */
export function stepSquare(square: Square, direction: Direction, config: GameConfig): Square | null {
  const result = stepCardinal(square.face, square.row, square.col, direction).square;
  if (result.face === square.face) return result;
  if (!config.interKingdomFaces.includes(square.face)) return null;
  if (!config.interKingdomFaces.includes(result.face)) return null;
  return result;
}

/** Lock Rule: a kingdom is unlocked once at least one move has been made in it. */
export function kingdomUnlocked(state: GameState, kingdomId: FaceId, config: GameConfig): boolean {
  if (!config.lockRuleEnabled) return true;
  const kingdom = state.kingdoms[kingdomId];
  return kingdom !== undefined && kingdom.movesMade > 0;
}

/** A cross-kingdom move is allowed only when both kingdoms are unlocked. */
export function canCrossBoundary(
  state: GameState,
  from: FaceId,
  to: FaceId,
  config: GameConfig,
): boolean {
  if (from === to) return true;
  return kingdomUnlocked(state, from, config) && kingdomUnlocked(state, to, config);
}
