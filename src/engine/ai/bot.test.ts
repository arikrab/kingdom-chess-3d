import { describe, expect, it } from 'vitest';
import { createBlankGameState } from '../game/state';
import { DEFAULT_CONFIG } from '../game/config';
import { squareKey } from '../game/board';
import type { GameState, Piece, PieceType, PlayerColor } from '../game/types';
import type { FaceId, Square } from '../types';
import { applyMove } from '../game/apply-move';
import { chooseBotMove } from './bot';

const OPEN = DEFAULT_CONFIG;

let counter = 0;

function piece(type: PieceType, owner: PlayerColor, face: FaceId): Piece {
  counter += 1;
  const p: Piece = { id: `b${counter}`, type, owner, originKingdomId: face };
  if (type === 'king') p.homeKingdomId = face;
  return p;
}

function stateWith(pieces: ReadonlyArray<[Square, Piece]>): GameState {
  const base = createBlankGameState('DRAW');
  const board: Record<string, Piece> = {};
  for (const [square, p] of pieces) board[squareKey(square)] = p;
  return { ...base, board, status: 'PLAYING' };
}

describe('chooseBotMove', () => {
  it('returns a legal move for easy difficulty', () => {
    const from: Square = { face: 'north', row: 6, col: 3 };
    const state = stateWith([[from, piece('pawn', 'white', 'north')]]);
    const move = chooseBotMove(state, OPEN, 'easy');
    expect(move).not.toBeNull();
    expect(move?.from).toEqual(from);
  });

  it('prefers an immediate capture on medium difficulty', () => {
    const state = stateWith([
      [{ face: 'north', row: 6, col: 3 }, piece('pawn', 'white', 'north')],
      [{ face: 'north', row: 5, col: 4 }, piece('pawn', 'black', 'north')],
    ]);
    const move = chooseBotMove(state, OPEN, 'medium');
    expect(move?.to).toEqual({ face: 'north', row: 5, col: 4 });
  });

  it('returns a move for hard and extreme difficulty', () => {
    const state = stateWith([
      [{ face: 'north', row: 6, col: 3 }, piece('pawn', 'white', 'north')],
      [{ face: 'north', row: 5, col: 4 }, piece('pawn', 'black', 'north')],
    ]);
    expect(chooseBotMove(state, OPEN, 'hard')).not.toBeNull();
    expect(chooseBotMove(state, OPEN, 'extreme')).not.toBeNull();
  });
});


describe('bot self-play sanity', () => {
  it('plays 80 bot-vs-bot plies without errors or corrupt state', () => {
    let state = stateWith([
      [{ face: 'north', row: 7, col: 4 }, piece('king', 'white', 'north')],
      [{ face: 'north', row: 6, col: 3 }, piece('pawn', 'white', 'north')],
      [{ face: 'north', row: 6, col: 4 }, piece('pawn', 'white', 'north')],
      [{ face: 'north', row: 6, col: 5 }, piece('rook', 'white', 'north')],
      [{ face: 'north', row: 0, col: 4 }, piece('king', 'black', 'north')],
      [{ face: 'north', row: 1, col: 3 }, piece('pawn', 'black', 'north')],
      [{ face: 'north', row: 1, col: 4 }, piece('pawn', 'black', 'north')],
      [{ face: 'north', row: 1, col: 5 }, piece('rook', 'black', 'north')],
    ]);
    for (let ply = 0; ply < 80; ply += 1) {
      const move = chooseBotMove(state, OPEN, 'hard');
      if (!move) break;
      state = applyMove(state, move, OPEN).state;
      expect(state.moveHistory.length).toBe(ply + 1);
      const ids = Object.values(state.board).map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const key of Object.keys(state.board)) {
        const [face, row, col] = key.split(':');
        expect(['north', 'south', 'east', 'west', 'top', 'bottom']).toContain(face);
        expect(Number(row)).toBeGreaterThanOrEqual(0);
        expect(Number(row)).toBeLessThanOrEqual(7);
        expect(Number(col)).toBeGreaterThanOrEqual(0);
        expect(Number(col)).toBeLessThanOrEqual(7);
      }
    }
    expect(state.moveHistory.length).toBeGreaterThan(5);
  });
});
