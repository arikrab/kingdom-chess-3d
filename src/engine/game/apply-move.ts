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
 * piece, bump the destination kingdom's move counter (for the Lock Rule),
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

  const placed: Piece = move.promotion !== undefined ? { ...piece, type: move.promotion } : piece;

  let board = withoutSquare(state.board, move.from);
  if (captured) board = withoutSquare(board, move.to);
  board = withPiece(board, move.to, placed);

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

  const next: GameState = {
    ...state,
    board,
    kingdoms,
    moveHistory: [...state.moveHistory, record],
    status: 'PLAYING',
  };

  return { state: advanceTurn(next), captured };
}
