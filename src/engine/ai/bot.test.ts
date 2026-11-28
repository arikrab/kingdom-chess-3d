import { describe, expect, it } from 'vitest';
import { createBlankGameState } from '../game/state';
import { DEFAULT_CONFIG } from '../game/config';
import { squareKey } from '../game/board';
import type { GameState, Piece, PieceType, PlayerColor } from '../game/types';
import type { FaceId, Square } from '../types';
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
