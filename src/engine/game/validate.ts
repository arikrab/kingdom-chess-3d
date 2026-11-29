import { getPiece } from './board';
import { DEFAULT_CONFIG } from './config';
import type { GameConfig } from './config';
import { generateMoves } from './movegen';
import type { GameState, Move, PieceType } from './types';

/** Promotion pieces a player may choose from (never King/Pawn). */
export const PROMOTION_CHOICES: readonly PieceType[] = ['queen', 'rook', 'bishop', 'knight'];

export type MoveValidation = { readonly ok: true } | { readonly ok: false; readonly reason: string };

function sameTarget(a: Move, b: Move): boolean {
  return a.to.face === b.to.face && a.to.row === b.to.row && a.to.col === b.to.col;
}

/**
 * Validate a move coming from untrusted input (network / saved games) against
 * the current state. Returns the first failing reason instead of throwing.
 *
 * The engine's `applyMove` assumes an already-validated move; a networked
 * server should call `validateMove` (or `isLegalMove`) first, so a peer cannot
 * move an opponent's piece or teleport a piece.
 */
export function validateMove(
  state: GameState,
  move: Move,
  config: GameConfig = DEFAULT_CONFIG,
): MoveValidation {
  if (state.status !== 'PLAYING') return { ok: false, reason: 'game-over' };
  const piece = getPiece(state.board, move.from);
  if (!piece) return { ok: false, reason: 'no-piece' };
  if (move.pieceId !== piece.id) return { ok: false, reason: 'piece-id-mismatch' };
  if (piece.owner !== state.activePlayer) return { ok: false, reason: 'not-your-piece' };

  const candidates = generateMoves(state, move.from, config).filter((m) => sameTarget(m, move));
  if (candidates.length === 0) return { ok: false, reason: 'illegal' };

  if (move.promotion !== undefined) {
    if (!PROMOTION_CHOICES.includes(move.promotion)) return { ok: false, reason: 'bad-promotion' };
    if (!candidates.some((m) => m.promotion !== undefined)) {
      return { ok: false, reason: 'not-a-promotion' };
    }
    return { ok: true };
  }

  const nonPromotion = candidates.find((m) => m.promotion === undefined);
  if (!nonPromotion) return { ok: false, reason: 'promotion-required' };
  if (nonPromotion.castling !== undefined && move.castling !== nonPromotion.castling) {
    return { ok: false, reason: 'castling-flag' };
  }
  if (nonPromotion.enPassant === true && move.enPassant !== true) {
    return { ok: false, reason: 'en-passant-flag' };
  }
  if (move.castling !== undefined && move.castling !== nonPromotion.castling) {
    return { ok: false, reason: 'castling-flag' };
  }
  if (move.enPassant === true && nonPromotion.enPassant !== true) {
    return { ok: false, reason: 'en-passant-flag' };
  }
  return { ok: true };
}

/** Convenience boolean wrapper around `validateMove`. */
export function isLegalMove(
  state: GameState,
  move: Move,
  config: GameConfig = DEFAULT_CONFIG,
): boolean {
  return validateMove(state, move, config).ok;
}
