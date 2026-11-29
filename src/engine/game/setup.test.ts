import { describe, expect, it } from 'vitest';
import { FACE_IDS } from '../types';
import { squareKey } from './board';
import { createStandardSetup } from './setup';
import type { PieceType } from './types';

const BACK_RANK: readonly PieceType[] = [
  'rook',
  'knight',
  'bishop',
  'queen',
  'king',
  'bishop',
  'knight',
  'rook',
];

describe('createStandardSetup', () => {
  it('lays out the full 192-piece, 12-Kings standard position on all six faces', () => {
    const state = createStandardSetup();

    expect(state.status).toBe('PLAYING');
    expect(state.tieBreakerMode).toBe('DRAW');
    expect(state.moveHistory).toEqual([]);
    expect(Object.keys(state.board)).toHaveLength(6 * 32);

    for (const face of FACE_IDS) {
      const onFace = Object.keys(state.board).filter((key) => key.startsWith(`${face}:`));
      expect(onFace).toHaveLength(32);

      for (let col = 0; col < 8; col += 1) {
        const whiteBack = state.board[squareKey({ face, row: 7, col })];
        const blackBack = state.board[squareKey({ face, row: 0, col })];
        const whitePawn = state.board[squareKey({ face, row: 6, col })];
        const blackPawn = state.board[squareKey({ face, row: 1, col })];
        expect(whiteBack?.type).toBe(BACK_RANK[col]);
        expect(whiteBack?.owner).toBe('white');
        expect(whiteBack?.originKingdomId).toBe(face);
        expect(blackBack?.type).toBe(BACK_RANK[col]);
        expect(blackBack?.owner).toBe('black');
        expect(blackBack?.originKingdomId).toBe(face);
        expect(whitePawn?.type).toBe('pawn');
        expect(whitePawn?.owner).toBe('white');
        expect(blackPawn?.type).toBe('pawn');
        expect(blackPawn?.owner).toBe('black');
      }

      // Each kingdom hosts one White and one Black King, homed on that face.
      const whiteKing = state.board[squareKey({ face, row: 7, col: 4 })];
      const blackKing = state.board[squareKey({ face, row: 0, col: 4 })];
      expect(whiteKing?.type).toBe('king');
      expect(whiteKing?.homeKingdomId).toBe(face);
      expect(blackKing?.type).toBe('king');
      expect(blackKing?.homeKingdomId).toBe(face);

      // Rows 2-5 stay empty in the starting position.
      for (const row of [2, 3, 4, 5]) {
        for (let col = 0; col < 8; col += 1) {
          expect(state.board[squareKey({ face, row, col })]).toBeUndefined();
        }
      }
    }
  });

  it('is pure and deterministic: two calls return an identical state with unique ids', () => {
    const first = createStandardSetup();
    const second = createStandardSetup();
    expect(second).toEqual(first);

    const ids = Object.values(first.board).map((piece) => piece.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
