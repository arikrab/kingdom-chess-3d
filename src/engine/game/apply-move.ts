import type { Square } from '../types';
import { getPiece, withPiece, withoutSquare } from './board';
import { DEFAULT_CONFIG } from './config';
import type { GameConfig } from './config';
import { advanceTurn } from './turn';
import type { GameState, Move, Piece } from './types';
import { resolveAfterMove } from './win';

export interface MoveOutcome {
  state: GameState;
  captured: Piece | null;
}

/**
 * Apply an already-validated move: relocate the piece, remove any captured
 * piece (including en passant), mark the piece as moved (disabling castling),
 * move the Rook for a castling move, bump the destination kingdom's move
 * counter (Lock Rule), record the move, update the en-passant target and
 * advance the turn.
 */
export function applyMove(state: GameState, move: Move, config: GameConfig = DEFAULT_CONFIG): MoveOutcome {
  const piece = getPiece(state.board, move.from);
  if (!piece) {
    throw new Error(`No piece at ${move.from.face}:${move.from.row}:${move.from.col}`);
  }
  const targetPiece = getPiece(state.board, move.to) ?? null;
  if (targetPiece && targetPiece.owner === piece.owner) {
    throw new Error('Cannot capture your own piece');
  }

  let captured: Piece | null = targetPiece;
  let board = withoutSquare(state.board, move.from);
  if (targetPiece) board = withoutSquare(board, move.to);

  // En passant: the captured pawn sits beside the mover, not on the target.
  if (move.enPassant) {
    const victimSquare: Square = { face: move.from.face, row: move.from.row, col: move.to.col };
    const victim = getPiece(board, victimSquare);
    if (victim) {
      captured = victim;
      board = withoutSquare(board, victimSquare);
    }
  }

  let placed: Piece = { ...piece, hasMoved: true };
  if (move.promotion !== undefined) {
    placed = { ...placed, type: move.promotion };
  }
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
    pieceType: piece.type,
    from: move.from,
    to: move.to,
    crossesFace: move.from.face !== move.to.face,
  };
  if (captured) record.capturedPieceId = captured.id;
  if (move.promotion !== undefined) record.promotion = move.promotion;
  if (move.castling !== undefined) record.castling = move.castling;
  if (move.enPassant) record.enPassant = true;

  const next: GameState = {
    ...state,
    board,
    kingdoms,
    moveHistory: [...state.moveHistory, record],
    status: 'PLAYING',
  };

  // A pawn double-step exposes an en-passant target for exactly one reply.
  if (
    piece.type === 'pawn' &&
    move.from.face === move.to.face &&
    Math.abs(move.to.row - move.from.row) === 2
  ) {
    next.enPassantTarget = {
      face: move.to.face,
      row: (move.from.row + move.to.row) / 2,
      col: move.to.col,
    };
  } else {
    delete next.enPassantTarget;
  }

  // Win pipeline runs before advanceTurn so capture records use the
  // pre-advance turn-cycle index.
  const resolved = resolveAfterMove(next, config, captured);
  return { state: advanceTurn(resolved), captured };
}
