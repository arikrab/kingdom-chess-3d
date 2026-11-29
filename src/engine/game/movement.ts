import { stepCardinal } from '../cube/transitions';
import type { Direction, FaceId, Square } from '../types';
import { DEFAULT_CONFIG } from './config';
import type { GameConfig } from './config';
import type { GameState, Piece } from './types';

// The unlock thresholds are rule values: they are defined in config.ts and
// re-exported here so existing importers (the UI unlock badge, tests) keep
// working unchanged.
export { KNIGHT_EDGE_UNLOCK_BOARD_MOVES, KNIGHT_EDGE_UNLOCK_TOTAL_PLIES } from './config';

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

/** One ply = one White or Black turn. */
export function pliesPlayed(state: GameState): number {
  return state.moveHistory.length;
}

/**
 * Entry rule for the Top and Bottom kingdoms.
 *
 * A piece's regular entry is through its own starting side: Black's rank-8 edge
 * borders Top and White's rank-1 edge borders Bottom. Every piece (except Pawns)
 * may use that side.
 *
 * Knights are the exception in two ways: their regular same-side entry is
 * completely unrestricted, but they may ALSO enter from the other side — where
 * they are limited to the middle rows 3-5 until the edge rows unlock, whichever
 * comes first of `config.knightEdgeUnlockBoardMoves` moves in that kingdom or
 * `config.knightEdgeUnlockTotalPlies` total plies. While
 * `config.sameSideEntryUntilUnlock` is true, non-Knights must land on their own
 * starting rows until that unlock; when it is false any row is allowed at once.
 */
export function canEnterTopBottom(
  state: GameState,
  piece: Piece,
  to: Square,
  config: GameConfig = DEFAULT_CONFIG,
): boolean {
  if (to.face !== 'top' && to.face !== 'bottom') return true;
  if (piece.type === 'pawn') return false;
  if (piece.type === 'knight') {
    // Knights may only use the middle rows until the edge rows unlock; this
    // applies to both entry sides so an early Knight cannot drop onto an edge
    // rank (e.g. capturing a King on rank 1 from across the seam).
    if (to.row >= 3 && to.row <= 5) return true;
    const boardMoves = state.kingdoms[to.face]?.movesMade ?? 0;
    return (
      boardMoves >= config.knightEdgeUnlockBoardMoves ||
      pliesPlayed(state) >= config.knightEdgeUnlockTotalPlies
    );
  }
  // Both colours may enter either Top or Bottom. Until the kingdom unlocks a
  // piece may only land on its own starting rows of that face (Black ranks 7-8
  // = rows 0-1, White ranks 1-2 = rows 6-7); after the unlock any row is open.
  // This still stops the opponent from crossing straight onto the far King's
  // edge, while letting e.g. a black Queen enter the Bottom on Black's side.
  if (!config.sameSideEntryUntilUnlock) return true;
  const boardMoves = state.kingdoms[to.face]?.movesMade ?? 0;
  const unlocked =
    boardMoves >= config.knightEdgeUnlockBoardMoves ||
    pliesPlayed(state) >= config.knightEdgeUnlockTotalPlies;
  if (unlocked) return true;
  return piece.owner === 'white' ? to.row >= 6 : to.row <= 1;
}
