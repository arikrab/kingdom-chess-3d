import type { FaceId } from '../types';
import type { Move, PieceType } from './types';

const FACE_LETTER: Record<FaceId, string> = {
  north: 'N',
  east: 'E',
  south: 'S',
  west: 'W',
  top: 'T',
  bottom: 'B',
};

const PROMOTION_LETTER: Record<PieceType, string> = {
  queen: 'Q',
  rook: 'R',
  bishop: 'B',
  knight: 'N',
  king: 'K',
  pawn: '',
};

/** Piece letter appended to a move, e.g. `= K`, `= N`, `= P`. */
const PIECE_LETTER: Record<PieceType, string> = {
  king: 'K',
  queen: 'Q',
  rook: 'R',
  bishop: 'B',
  knight: 'N',
  pawn: 'P',
};

/** Cube square label, e.g. `north` row 6 col 0 → `Na2`. */
export function squareLabel(face: FaceId, row: number, col: number): string {
  return `${FACE_LETTER[face]}${String.fromCharCode(97 + col)}${8 - row}`;
}

/**
 * Human-readable notation for a played move. Castling is `0-0` / `0-0-0`;
 * captures use `×`; promotions append `=Q`; en passant appends ` e.p.`.
 * The from-square is always included, so no disambiguation text is needed.
 * The caller usually prefixes the piece glyph (e.g. `♞ Nb8→Na6`).
 */
export function describeMove(move: Move): string {
  if (move.castling === 'kingside') return '0-0 = K';
  if (move.castling === 'queenside') return '0-0-0 = K';

  const from = squareLabel(move.from.face, move.from.row, move.from.col);
  const to = squareLabel(move.to.face, move.to.row, move.to.col);
  const arrow = move.capturedPieceId !== undefined || move.enPassant === true ? '×' : '→';
  // Promotion shows the piece the Pawn becomes, e.g. `Na7→Na8 = Q`.
  if (move.promotion !== undefined) return `${from}${arrow}${to} = ${PROMOTION_LETTER[move.promotion]}`;
  const enPassant = move.enPassant === true ? ' e.p.' : '';
  const letter = move.pieceType !== undefined ? PIECE_LETTER[move.pieceType] : '';
  const suffix = letter !== '' ? ` = ${letter}` : '';
  return `${from}${arrow}${to}${enPassant}${suffix}`;
}
