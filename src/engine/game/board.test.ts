import { describe, expect, it } from 'vitest';
import { getPiece, parseSquareKey, squareKey, withPiece, withoutSquare } from './board';
import type { Piece } from './types';

const piece: Piece = { id: 'p1', type: 'rook', owner: 'white', originKingdomId: 'north' };

describe('square keys', () => {
  it('round-trips a square', () => {
    const square = { face: 'east' as const, row: 3, col: 5 };
    expect(parseSquareKey(squareKey(square))).toEqual(square);
  });

  it('rejects malformed keys', () => {
    expect(() => parseSquareKey('north:3')).toThrow();
    expect(() => parseSquareKey('bad:0:0')).toThrow();
    expect(() => parseSquareKey('north:9:0')).toThrow();
    expect(() => parseSquareKey('north:0:8')).toThrow();
  });
});

describe('board operations', () => {
  it('puts, gets and removes a piece immutably', () => {
    const square = { face: 'north' as const, row: 0, col: 0 };
    const board = withPiece({}, square, piece);
    expect(getPiece(board, square)).toEqual(piece);
    expect(getPiece(board, { face: 'north', row: 0, col: 1 })).toBeUndefined();
    expect(withoutSquare(board, square)).toEqual({});
    expect(getPiece(board, square)).toEqual(piece);
  });
});
