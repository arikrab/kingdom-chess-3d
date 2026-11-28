import type { Square } from '../types';
import { getPiece } from './board';
import { BELT_ROWS, BELT_WIDTH, fromBelt, toBelt, wrapCol } from './belt';
import type { GameConfig } from './config';
import { isOnCooldown } from './cooldown';
import { canCrossBoundary } from './movement';
import type { GameState, Move, Piece } from './types';

type Delta = readonly [number, number];

const ROOK_DELTAS: readonly Delta[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];
const BISHOP_DELTAS: readonly Delta[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const KING_DELTAS: readonly Delta[] = [...ROOK_DELTAS, ...BISHOP_DELTAS];
const KNIGHT_DELTAS: readonly Delta[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

function rowOk(row: number): boolean {
  return row >= 0 && row < BELT_ROWS;
}

function canOccupy(
  state: GameState,
  piece: Piece,
  from: Square,
  to: Square,
  config: GameConfig,
): boolean {
  const target = getPiece(state.board, to);
  if (target && target.owner === piece.owner) return false;
  if (to.face !== from.face && !canCrossBoundary(state, from.face, to.face, config)) return false;
  return true;
}

/**
 * Pseudo-legal moves for the piece on `from`.
 *
 * Movement is defined on the belt cylinder: horizontal steps wrap around the
 * four kingdoms (north→east→south→west→north); vertical steps stop at the top
 * and bottom rims (Top/Bottom are ignored). Knights, bishops, rooks, queens and
 * kings all extend across the ring; only pawns move straight within a kingdom
 * (their diagonal captures may still wrap onto a neighbouring board).
 *
 * Castling / en passant are standard and kept for the interactive layer; this
 * function returns their prerequisite moves only through normal king/pawn moves.
 */
export function generateMoves(state: GameState, from: Square, config: GameConfig): Move[] {
  const piece = getPiece(state.board, from);
  if (!piece) return [];
  if (isOnCooldown(state, piece.id)) return [];
  const belt = toBelt(from);
  if (belt === null) return [];

  const moves: Move[] = [];
  const push = (to: Square): void => {
    moves.push({ pieceId: piece.id, from, to, crossesFace: from.face !== to.face });
  };

  if (piece.type === 'knight') {
    for (const [dr, dc] of KNIGHT_DELTAS) {
      const row = belt.row + dr;
      if (!rowOk(row)) continue;
      const to = fromBelt({ row, col: wrapCol(belt.col + dc) });
      if (canOccupy(state, piece, from, to, config)) push(to);
    }
    return moves;
  }

  if (piece.type === 'pawn') {
    const dir = piece.owner === 'white' ? -1 : 1;
    const startRow = piece.owner === 'white' ? 6 : 1;
    const promotionRow = piece.owner === 'white' ? 0 : 7;
    const pushPawn = (to: Square): void => {
      const move: Move = { pieceId: piece.id, from, to, crossesFace: from.face !== to.face };
      if (to.row === promotionRow) move.promotion = 'queen';
      moves.push(move);
    };

    const oneRow = belt.row + dir;
    if (rowOk(oneRow)) {
      const one = fromBelt({ row: oneRow, col: belt.col });
      if (!getPiece(state.board, one)) {
        pushPawn(one);
        if (belt.row === startRow) {
          const twoRow = belt.row + dir * 2;
          if (rowOk(twoRow)) {
            const two = fromBelt({ row: twoRow, col: belt.col });
            if (!getPiece(state.board, two)) pushPawn(two);
          }
        }
      }
    }
    for (const dc of [-1, 1]) {
      const row = belt.row + dir;
      if (!rowOk(row)) continue;
      const to = fromBelt({ row, col: wrapCol(belt.col + dc) });
      const target = getPiece(state.board, to);
      if (target && target.owner !== piece.owner && canOccupy(state, piece, from, to, config)) {
        pushPawn(to);
      }
    }
    return moves;
  }

  const deltas =
    piece.type === 'rook' ? ROOK_DELTAS : piece.type === 'bishop' ? BISHOP_DELTAS : KING_DELTAS;
  const sliding = piece.type === 'rook' || piece.type === 'bishop' || piece.type === 'queen';

  for (const [dr, dc] of deltas) {
    let row = belt.row + dr;
    let col = belt.col + dc;
    let steps = 0;
    while (rowOk(row) && steps < BELT_WIDTH) {
      const to = fromBelt({ row, col: wrapCol(col) });
      if (!canOccupy(state, piece, from, to, config)) break;
      push(to);
      if (getPiece(state.board, to)) break; // capture ends the ray
      if (!sliding) break;
      row += dr;
      col += dc;
      steps += 1;
    }
  }
  return moves;
}
