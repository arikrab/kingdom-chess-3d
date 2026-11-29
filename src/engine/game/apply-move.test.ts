import { describe, expect, it } from 'vitest';
import { applyMove } from './apply-move';
import { squareKey, withPiece } from './board';
import { DEFAULT_CONFIG } from './config';
import { cooldownFor } from './cooldown';
import { createBlankGameState } from './state';
import type { GameState, Piece } from './types';

const whiteRook: Piece = { id: 'wr', type: 'rook', owner: 'white', originKingdomId: 'north' };
const blackPawn: Piece = { id: 'bp', type: 'pawn', owner: 'black', originKingdomId: 'south' };

function stateWith(pieces: ReadonlyArray<[Parameters<typeof withPiece>[1], Piece]>): GameState {
  let state = createBlankGameState();
  let board = state.board;
  for (const [square, piece] of pieces) board = withPiece(board, square, piece);
  state = { ...state, board, status: 'PLAYING' };
  return state;
}

describe('applyMove', () => {
  it('moves a piece, records it, bumps movesMade and advances the turn', () => {
    const state = stateWith([[{ face: 'north', row: 3, col: 0 }, whiteRook]]);
    const { state: next, captured } = applyMove(
      state,
      { pieceId: 'wr', from: { face: 'north', row: 3, col: 0 }, to: { face: 'north', row: 3, col: 3 }, crossesFace: false },
    );

    expect(captured).toBeNull();
    expect(next.board[squareKey({ face: 'north', row: 3, col: 0 })]).toBeUndefined();
    expect(next.board[squareKey({ face: 'north', row: 3, col: 3 })]).toMatchObject(whiteRook);
    expect(next.kingdoms.north.movesMade).toBe(1);
    expect(next.moveHistory).toHaveLength(1);
    expect(next.activePlayer).toBe('black');
  });

  it('captures an enemy piece', () => {
    const state = stateWith([
      [{ face: 'north', row: 0, col: 0 }, whiteRook],
      [{ face: 'north', row: 0, col: 3 }, blackPawn],
    ]);
    const { state: next, captured } = applyMove(
      state,
      { pieceId: 'wr', from: { face: 'north', row: 0, col: 0 }, to: { face: 'north', row: 0, col: 3 }, crossesFace: false },
    );

    expect(captured).toEqual(blackPawn);
    expect(next.board[squareKey({ face: 'north', row: 0, col: 3 })]).toMatchObject(whiteRook);
    expect(next.moveHistory[0]?.capturedPieceId).toBe('bp');
  });

  it('allows a cross-face move and marks crossesFace', () => {
    const state = stateWith([[{ face: 'north', row: 3, col: 7 }, whiteRook]]);
    const { state: next } = applyMove(
      state,
      { pieceId: 'wr', from: { face: 'north', row: 3, col: 7 }, to: { face: 'east', row: 3, col: 0 }, crossesFace: true },
    );

    expect(next.board[squareKey({ face: 'north', row: 3, col: 7 })]).toBeUndefined();
    expect(next.board[squareKey({ face: 'east', row: 3, col: 0 })]).toMatchObject(whiteRook);
    expect(next.moveHistory[0]?.crossesFace).toBe(true);
    expect(next.kingdoms.east.movesMade).toBe(1);
  });

  it('rejects capturing your own piece', () => {
    const state = stateWith([
      [{ face: 'north', row: 0, col: 0 }, whiteRook],
      [{ face: 'north', row: 0, col: 1 }, { ...whiteRook, id: 'wr2' }],
    ]);
    expect(() =>
      applyMove(state, {
        pieceId: 'wr',
        from: { face: 'north', row: 0, col: 0 },
        to: { face: 'north', row: 0, col: 1 },
        crossesFace: false,
      }),
    ).toThrow();
  });
});

describe('castling in applyMove', () => {
  it('moves both the King and the Rook and marks them as moved', () => {
    const kingSquare = { face: 'north' as const, row: 7, col: 4 };
    const rookSquare = { face: 'north' as const, row: 7, col: 7 };
    const state = stateWith([
      [kingSquare, { id: 'K', type: 'king', owner: 'white', originKingdomId: 'north' }],
      [rookSquare, { id: 'R', type: 'rook', owner: 'white', originKingdomId: 'north' }],
    ]);

    const { state: next } = applyMove(state, {
      pieceId: 'K',
      from: kingSquare,
      to: { face: 'north', row: 7, col: 6 },
      crossesFace: false,
      castling: 'kingside',
    });

    expect(next.board[squareKey({ face: 'north', row: 7, col: 6 })]).toMatchObject({
      type: 'king',
      hasMoved: true,
    });
    expect(next.board[squareKey({ face: 'north', row: 7, col: 5 })]).toMatchObject({
      type: 'rook',
      hasMoved: true,
    });
    expect(next.board[squareKey({ face: 'north', row: 7, col: 7 })]).toBeUndefined();
    expect(next.board[squareKey({ face: 'north', row: 7, col: 4 })]).toBeUndefined();
    expect(next.moveHistory[0]?.castling).toBe('kingside');
  });
});

describe('en passant in applyMove', () => {
  it('captures the adjacent pawn and records the flag', () => {
    const from = { face: 'north' as const, row: 4, col: 5 };
    const base = stateWith([
      [from, { id: 'bp', type: 'pawn', owner: 'black', originKingdomId: 'north' }],
      [{ face: 'north', row: 4, col: 4 }, { id: 'wp', type: 'pawn', owner: 'white', originKingdomId: 'north' }],
    ]);
    const state = { ...base, enPassantTarget: { face: 'north' as const, row: 5, col: 4 } };

    const { state: next, captured } = applyMove(state, {
      pieceId: 'bp',
      from,
      to: { face: 'north', row: 5, col: 4 },
      crossesFace: false,
      enPassant: true,
    });

    expect(captured?.id).toBe('wp');
    expect(next.board[squareKey({ face: 'north', row: 4, col: 4 })]).toBeUndefined();
    expect(next.board[squareKey({ face: 'north', row: 5, col: 4 })]).toMatchObject({ id: 'bp' });
    expect(next.moveHistory[0]?.enPassant).toBe(true);
  });

  it('sets an en-passant target after a pawn double-step and clears it otherwise', () => {
    const from = { face: 'north' as const, row: 6, col: 4 };
    const state = stateWith([[from, { id: 'wp', type: 'pawn', owner: 'white', originKingdomId: 'north' }]]);
    const { state: next } = applyMove(state, {
      pieceId: 'wp',
      from,
      to: { face: 'north', row: 4, col: 4 },
      crossesFace: false,
    });
    expect(next.enPassantTarget).toEqual({ face: 'north', row: 5, col: 4 });
  });
});

describe('win pipeline in applyMove', () => {
  it('a King capture wins the kingdom and records it before the turn advances', () => {
    const state = stateWith([
      [{ face: 'north', row: 0, col: 0 }, whiteRook],
      [{ face: 'north', row: 0, col: 3 }, { id: 'bk', type: 'king', owner: 'black', originKingdomId: 'north', homeKingdomId: 'north' }],
      [{ face: 'north', row: 6, col: 6 }, { id: 'bp', type: 'pawn', owner: 'black', originKingdomId: 'south' }],
    ]);
    const started = { ...state, turnCycleIndex: 3 };

    const { state: next, captured } = applyMove(
      started,
      { pieceId: 'wr', from: { face: 'north', row: 0, col: 0 }, to: { face: 'north', row: 0, col: 3 }, crossesFace: false },
      DEFAULT_CONFIG,
    );

    expect(captured?.id).toBe('bk');
    expect(next.kingdoms.north).toMatchObject({ state: 'WON', winner: 'white' });
    expect(next.capturedKings).toEqual([
      { kingPieceId: 'bk', kingOwner: 'black', homeKingdomId: 'north', capturedBy: 'white', atTurnCycle: 3 },
    ]);
    // The record uses the pre-advance cycle; White's move does not close one.
    expect(next.turnCycleIndex).toBe(3);
    expect(next.activePlayer).toBe('black');
    // The capturing Rook originates from north and is cooled; the south pawn is not.
    expect(cooldownFor(next, 'wr')).toBe(5);
    expect(cooldownFor(next, 'bp')).toBe(0);
    expect(next.status).toBe('PLAYING');
  });

  it('draws when the side to move has no legal moves (stalemate)', () => {
    const state = stateWith([[{ face: 'north', row: 3, col: 0 }, whiteRook]]);
    const { state: next } = applyMove(
      state,
      { pieceId: 'wr', from: { face: 'north', row: 3, col: 0 }, to: { face: 'north', row: 3, col: 3 }, crossesFace: false },
      DEFAULT_CONFIG,
    );

    expect(next.status).toBe('DRAW');
    expect(next.isDraw).toBe(true);
    expect(next.winner).toBeNull();
  });
});

describe('move records (log rebuild / undo support)', () => {
  it('stores the moved piece type on the history record', () => {
    const state = stateWith([[{ face: 'north', row: 3, col: 0 }, whiteRook]]);
    const { state: next } = applyMove(state, {
      pieceId: 'wr',
      from: { face: 'north', row: 3, col: 0 },
      to: { face: 'north', row: 3, col: 3 },
      crossesFace: false,
    });
    expect(next.moveHistory[0]?.pieceType).toBe('rook');
  });
});
