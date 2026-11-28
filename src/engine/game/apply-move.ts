import type { Square } from '../types';
import { getPiece, withPiece, withoutSquare } from './board';
import type { GameConfig } from './config';
import { advanceTurn } from './turn';
import type { GameState, Move, Piece } from './types';

export interface MoveOutcome {
  state: GameState;
  captured: Piece | null;
}

/**
 * Apply an already-validated move: relocate the piece, remove any captured
 * piece, mark the piece as moved (disabling castling), move the Rook for a
 * castling move, bump the destination kingdom's move counter (Lock Rule),
 * record the move and advance the turn.
 */
export function applyMove(state: GameState, move: Move, _config?: GameConfig): MoveOutcome {
  const piece = getPiece(state.board, move.from);
  if (!piece) {
    throw new Error(`No piece at ${move.from.face}:${move.from.row}:${move.from.col}`);
  }
  const captured = getPiece(state.board, move.to) ?? null;
  if (captured && captured.owner === piece.owner) {
    throw new Error('Cannot capture your own piece');
  }

  let placed: Piece = { ...piece, hasMoved: true };
  if (move.promotion !== undefined) {
    placed = { ...placed, type: move.promotion };
  }

  let board = withoutSquare(state.board, move.from);
  if (captured) board = withoutSquare(board, move.to);
  board = withPiece(board, move.to, placed);

  // Castling moves the Rook to the other side of the King.
  if (move.castling !== undefined) {
    const rookFrom: Square = {
      face: move.from.face,
      row: move.from.row,
      col: move.castling === 'kingside' ? 7 : 0,
    };
    const rookTo: Square = {
      face: move.from.face,
      row: move.from.row,
      col: move.castling === 'kingside' ? 5 : 3,
    };
    const rook = getPiece(board, rookFrom);
    if (rook) {
      board = withPiece(withoutSquare(board, rookFrom), rookTo, { ...rook, hasMoved: true });
    }
  }

  const destination = state.kingdoms[move.to.face];
  const kingdoms = { ...state.kingdoms };
  if (destination) {
    kingdoms[move.to.face] = { ...destination, movesMade: destination.movesMade + 1 };
  }

  const record: Move = {
    pieceId: move.pieceId,
    from: move.from,
    to: move.to,
    crossesFace: move.from.face !== move.to.face,
  };
  if (captured) record.capturedPieceId = captured.id;
  if (move.promotion !== undefined) record.promotion = move.promotion;
  if (move.castling !== undefined) record.castling = move.castling;

  const next: GameState = {
    ...state,
    board,
    kingdoms,
    moveHistory: [...state.moveHistory, record],
    status: 'PLAYING',
  };

  return { state: advanceTurn(next), captured };
}
