import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from './config';
import { squareKey } from './board';
import { createBlankGameState } from './state';
import type { GameState, Move, Piece, PieceType, PlayerColor } from './types';
import type { FaceId, Square } from '../types';
import { isLegalMove, validateMove } from './validate';

let counter = 0;

function piece(type: PieceType, owner: PlayerColor = 'white', face: FaceId = 'north'): Piece {
  counter += 1;
  const p: Piece = { id: `v${counter}`, type, owner, originKingdomId: face };
  if (type === 'king') p.homeKingdomId = face;
  return p;
}

const sq = (face: FaceId, row: number, col: number): Square => ({ face, row, col });

function stateWith(entries: ReadonlyArray<[Square, Piece]>): GameState {
  const base = createBlankGameState('DRAW');
  const board: Record<string, Piece> = {};
  for (const [square, p] of entries) board[squareKey(square)] = p;
  return { ...base, board, status: 'PLAYING' };
}

function move(from: Square, to: Square, extra: Partial<Move> = {}): Move {
  return { pieceId: '?', from, to, crossesFace: from.face !== to.face, ...extra };
}

describe('validateMove', () => {
  it('accepts a legal move and its boolean wrapper', () => {
    const p = piece('pawn');
    const state = stateWith([[sq('north', 6, 0), p]]);
    const m = move(sq('north', 6, 0), sq('north', 5, 0), { pieceId: p.id });
    expect(validateMove(state, m, DEFAULT_CONFIG)).toEqual({ ok: true });
    expect(isLegalMove(state, m, DEFAULT_CONFIG)).toBe(true);
  });

  it('rejects a missing piece', () => {
    const state = stateWith([]);
    expect(validateMove(state, move(sq('north', 3, 3), sq('north', 2, 3), { pieceId: 'x' }))).toEqual({
      ok: false,
      reason: 'no-piece',
    });
  });

  it('rejects the opponent’s piece', () => {
    const p = piece('pawn', 'black');
    const state = stateWith([[sq('north', 1, 0), p]]);
    const m = move(sq('north', 1, 0), sq('north', 2, 0), { pieceId: p.id });
    expect(validateMove(state, m, DEFAULT_CONFIG)).toEqual({ ok: false, reason: 'not-your-piece' });
  });

  it('rejects a mismatched piece id', () => {
    const p = piece('pawn');
    const state = stateWith([[sq('north', 6, 0), p]]);
    const m = move(sq('north', 6, 0), sq('north', 5, 0), { pieceId: 'someone-else' });
    expect(validateMove(state, m, DEFAULT_CONFIG)).toEqual({
      ok: false,
      reason: 'piece-id-mismatch',
    });
  });

  it('rejects an illegal destination', () => {
    const p = piece('pawn');
    const state = stateWith([[sq('north', 6, 0), p]]);
    const m = move(sq('north', 6, 0), sq('north', 3, 3), { pieceId: p.id });
    expect(validateMove(state, m, DEFAULT_CONFIG)).toEqual({ ok: false, reason: 'illegal' });
  });

  it('rejects any move once the game is over', () => {
    const p = piece('pawn');
    const state = { ...stateWith([[sq('north', 6, 0), p]]), status: 'WON' as const };
    const m = move(sq('north', 6, 0), sq('north', 5, 0), { pieceId: p.id });
    expect(validateMove(state, m, DEFAULT_CONFIG)).toEqual({ ok: false, reason: 'game-over' });
  });

  it('requires a promotion choice and accepts a legal one', () => {
    const p = piece('pawn');
    const state = stateWith([[sq('north', 1, 0), p]]);
    const base = move(sq('north', 1, 0), sq('north', 0, 0), { pieceId: p.id });
    expect(validateMove(state, base, DEFAULT_CONFIG)).toEqual({
      ok: false,
      reason: 'promotion-required',
    });
    expect(
      validateMove(state, { ...base, promotion: 'knight' }, DEFAULT_CONFIG),
    ).toEqual({ ok: true });
    expect(validateMove(state, { ...base, promotion: 'king' }, DEFAULT_CONFIG)).toEqual({
      ok: false,
      reason: 'bad-promotion',
    });
  });

  it('requires the castling flag for a castling move', () => {
    const king = piece('king');
    const rook = piece('rook');
    const state = stateWith([
      [sq('north', 7, 4), king],
      [sq('north', 7, 7), rook],
    ]);
    const base = move(sq('north', 7, 4), sq('north', 7, 6), { pieceId: king.id });
    expect(validateMove(state, base, DEFAULT_CONFIG)).toEqual({ ok: false, reason: 'castling-flag' });
    expect(
      validateMove(state, { ...base, castling: 'kingside' }, DEFAULT_CONFIG),
    ).toEqual({ ok: true });
  });

  it('requires the en-passant flag for an en-passant capture', () => {
    const white = piece('pawn');
    const black = piece('pawn', 'black');
    const state: GameState = {
      ...stateWith([
        [sq('north', 4, 3), white],
        [sq('north', 4, 4), black],
      ]),
      activePlayer: 'black',
      enPassantTarget: sq('north', 5, 3),
    };
    const base = move(sq('north', 4, 4), sq('north', 5, 3), { pieceId: black.id });
    expect(validateMove(state, base, DEFAULT_CONFIG)).toEqual({ ok: false, reason: 'en-passant-flag' });
    expect(validateMove(state, { ...base, enPassant: true }, DEFAULT_CONFIG)).toEqual({ ok: true });
  });
});
