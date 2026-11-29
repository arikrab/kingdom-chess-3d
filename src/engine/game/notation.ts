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
  if (move.castling === 'kingside') return '0-0';
  if (move.castling === 'queenside') return '0-0-0';

  const from = squareLabel(move.from.face, move.from.row, move.from.col);
  const to = squareLabel(move.to.face, move.to.row, move.to.col);
  const capture = move.capturedPieceId !== undefined || move.enPassant === true;
  const promotion = move.promotion !== undefined ? `=${PROMOTION_LETTER[move.promotion]}` : '';
  const enPassant = move.enPassant === true ? ' e.p.' : '';
  return `${from}${capture ? '×' : '→'}${to}${promotion}${enPassant}`;
}
