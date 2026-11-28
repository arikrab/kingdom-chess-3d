import { isFaceId } from '../types';
import type { Square } from '../types';
import type { Piece, SquareKey } from './types';

export function squareKey(square: Square): SquareKey {
  return `${square.face}:${square.row}:${square.col}`;
}

export function parseSquareKey(key: SquareKey): Square {
  const [face, rowRaw, colRaw] = key.split(':');
  if (face === undefined || rowRaw === undefined || colRaw === undefined) {
    throw new Error(`Invalid square key: ${key}`);
  }
  if (!isFaceId(face)) {
    throw new Error(`Invalid square key face: ${key}`);
  }
  const row = Number(rowRaw);
  const col = Number(colRaw);
  if (
    !Number.isInteger(row) ||
    !Number.isInteger(col) ||
    row < 0 ||
    row > 7 ||
    col < 0 ||
    col > 7
  ) {
    throw new Error(`Invalid square key coords: ${key}`);
  }
  return { face, row, col };
}

export function getPiece(board: Record<SquareKey, Piece>, square: Square): Piece | undefined {
  return board[squareKey(square)];
}

export function withPiece(
  board: Record<SquareKey, Piece>,
  square: Square,
  piece: Piece,
): Record<SquareKey, Piece> {
  return { ...board, [squareKey(square)]: piece };
}

export function withoutSquare(
  board: Record<SquareKey, Piece>,
  square: Square,
): Record<SquareKey, Piece> {
  const next: Record<SquareKey, Piece> = { ...board };
  delete next[squareKey(square)];
  return next;
}
