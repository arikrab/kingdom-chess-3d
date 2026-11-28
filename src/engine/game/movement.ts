import { stepCardinal } from '../cube/transitions';
import type { Direction, FaceId, Square } from '../types';
import type { GameConfig } from './config';
import type { GameState, Piece } from './types';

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

/** Moves made in a Top/Bottom kingdom that open its edge rows to Knights. */
export const KNIGHT_EDGE_UNLOCK_BOARD_MOVES = 14;

/** Total plies after which the edge rows open on both Top and Bottom. */
export const KNIGHT_EDGE_UNLOCK_TOTAL_PLIES = 80;

/** One ply = one White or Black turn. */
export function pliesPlayed(state: GameState): number {
  return state.moveHistory.length;
}

/**
 * Entry rule for the Top and Bottom kingdoms.
 *
 * Each colour's back rank touches one of them: Black's rank-8 edge borders Top
 * and White's rank-1 edge borders Bottom, so a piece may only enter the face on
 * its own starting side. Knights are the exception — they may enter either face,
 * but only the middle rows 3-5 until the edge rows unlock: whichever comes first
 * of KNIGHT_EDGE_UNLOCK_BOARD_MOVES moves made in that kingdom or
 * KNIGHT_EDGE_UNLOCK_TOTAL_PLIES total plies.
 */
export function canEnterTopBottom(state: GameState, piece: Piece, to: Square): boolean {
  if (to.face !== 'top' && to.face !== 'bottom') return true;
  if (piece.type === 'pawn') return false;
  if (piece.type === 'knight') {
    if (to.row >= 3 && to.row <= 5) return true;
    const boardMoves = state.kingdoms[to.face]?.movesMade ?? 0;
    return (
      boardMoves >= KNIGHT_EDGE_UNLOCK_BOARD_MOVES ||
      pliesPlayed(state) >= KNIGHT_EDGE_UNLOCK_TOTAL_PLIES
    );
  }
  const ownSide = piece.owner === 'white' ? 'bottom' : 'top';
  return to.face === ownSide;
}
