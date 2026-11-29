import { describe, expect, it } from 'vitest';
import type { FaceId, Square } from '../types';
import { addCooldown } from './cooldown';
import { squareKey, withPiece } from './board';
import { DEFAULT_CONFIG } from './config';
import { fromBelt, toBelt } from './belt';
import { generateMoves } from './movegen';
import { createBlankGameState } from './state';
import type { GameState, Move, Piece, PieceType } from './types';

const OPEN = { ...DEFAULT_CONFIG, lockRuleEnabled: false };

function piece(id: string, type: PieceType, owner: 'white' | 'black', origin: FaceId): Piece {
  return { id, type, owner, originKingdomId: origin };
}

function stateWith(entries: ReadonlyArray<[Square, Piece]>): GameState {
  let board = createBlankGameState().board;
  for (const [square, p] of entries) board = withPiece(board, square, p);
  const base = createBlankGameState();
  return { ...base, board, status: 'PLAYING' };
}

function dests(state: GameState, from: Square, open = OPEN): Set<string> {
  return new Set(generateMoves(state, from, open).map((m) => squareKey(m.to)));
}

describe('belt coordinates', () => {
  it('round-trips every belt square', () => {
    const square: Square = { face: 'south', row: 5, col: 3 };
    expect(fromBelt(toBelt(square)!)).toEqual(square);
  });

  it('maps the ring order north -> east -> south -> west', () => {
    expect(toBelt({ face: 'north', row: 0, col: 0 })!.col).toBe(0);
    expect(toBelt({ face: 'east', row: 0, col: 0 })!.col).toBe(8);
    expect(toBelt({ face: 'south', row: 0, col: 0 })!.col).toBe(16);
    expect(toBelt({ face: 'west', row: 0, col: 0 })!.col).toBe(24);
  });
});

describe('rook (extends across the ring)', () => {
  const from: Square = { face: 'north', row: 4, col: 4 };

  it('slides horizontally across all four kingdoms', () => {
    const d = dests(stateWith([[from, piece('r', 'rook', 'white', 'north')]]), from);
    expect(d.has(squareKey({ face: 'east', row: 4, col: 0 }))).toBe(true);
    expect(d.has(squareKey({ face: 'south', row: 4, col: 0 }))).toBe(true);
    expect(d.has(squareKey({ face: 'west', row: 4, col: 7 }))).toBe(true);
  });

  it('slides vertically and enters Top on its own rows (not the opponent side)', () => {
    const d = dests(stateWith([[from, piece('r', 'rook', 'white', 'north')]]), from);
    expect(d.has(squareKey({ face: 'north', row: 0, col: 4 }))).toBe(true);
    expect(d.has(squareKey({ face: 'north', row: 7, col: 4 }))).toBe(true);
    // White may enter the Top on its own rows (6-7)…
    expect(d.has(squareKey({ face: 'top', row: 7, col: 4 }))).toBe(true);
    expect(d.has(squareKey({ face: 'top', row: 6, col: 4 }))).toBe(true);
    // …but not the Black side of the Top before the unlock.
    expect(d.has(squareKey({ face: 'top', row: 0, col: 4 }))).toBe(false);
  });

  it('cannot land on its own piece (but may go around the ring the other way)', () => {
    const d = dests(
      stateWith([
        [from, piece('r', 'rook', 'white', 'north')],
        [{ face: 'north', row: 4, col: 6 }, piece('p', 'pawn', 'white', 'north')],
      ]),
      from,
    );
    expect(d.has(squareKey({ face: 'north', row: 4, col: 5 }))).toBe(true);
    expect(d.has(squareKey({ face: 'north', row: 4, col: 6 }))).toBe(false);
    // The ring lets the rook approach col 7 from the other direction.
    expect(d.has(squareKey({ face: 'north', row: 4, col: 7 }))).toBe(true);
  });
});

describe('bishop (same colour, across kingdoms)', () => {
  it('keeps its square colour even when wrapping', () => {
    const from: Square = { face: 'north', row: 4, col: 4 };
    const moves = generateMoves(stateWith([[from, piece('b', 'bishop', 'white', 'north')]]), from, OPEN);
    const fromBeltSq = toBelt(from)!;
    const parity = (fromBeltSq.row + fromBeltSq.col) % 2;
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) {
      const b = toBelt(m.to)!;
      expect((b.row + b.col) % 2).toBe(parity);
    }
  });
});

describe('knight (L-shape slides across the seam)', () => {
  it('wraps a +1/+2 jump onto the next kingdom', () => {
    const from: Square = { face: 'north', row: 0, col: 6 };
    const d = dests(stateWith([[from, piece('n', 'knight', 'white', 'north')]]), from);
    expect(d.has(squareKey({ face: 'east', row: 1, col: 0 }))).toBe(true);
  });
});

describe('king (single steps wrap around the seam)', () => {
  it('has 8 neighbours and wraps left onto west', () => {
    const from: Square = { face: 'north', row: 4, col: 0 };
    const d = dests(stateWith([[from, piece('k', 'king', 'white', 'north')]]), from);
    expect(d.size).toBe(8);
    expect(d.has(squareKey({ face: 'west', row: 4, col: 7 }))).toBe(true);
  });
});

describe('pawn', () => {
  it('advances one and two squares from its start rank', () => {
    const from: Square = { face: 'north', row: 6, col: 4 };
    const d = dests(stateWith([[from, piece('p', 'pawn', 'white', 'north')]]), from);
    expect(d.has(squareKey({ face: 'north', row: 5, col: 4 }))).toBe(true);
    expect(d.has(squareKey({ face: 'north', row: 4, col: 4 }))).toBe(true);
  });

  it('captures diagonally and can wrap onto the next kingdom', () => {
    const from: Square = { face: 'north', row: 6, col: 7 };
    const state = stateWith([
      [from, piece('p', 'pawn', 'white', 'north')],
      [{ face: 'east', row: 5, col: 0 }, piece('e', 'pawn', 'black', 'east')],
    ]);
    const d = dests(state, from);
    expect(d.has(squareKey({ face: 'east', row: 5, col: 0 }))).toBe(true);
  });

  it('promotes on reaching the last rank', () => {
    const from: Square = { face: 'north', row: 1, col: 4 };
    const moves = generateMoves(stateWith([[from, piece('p', 'pawn', 'white', 'north')]]), from, OPEN);
    const promo = moves.find((m) => m.to.row === 0 && m.to.face === 'north');
    expect(promo?.promotion).toBe('queen');
  });
});

describe('top/bottom kingdoms are playable', () => {
  it('gives a piece on Top legal moves', () => {
    const from: Square = { face: 'top', row: 4, col: 4 };
    const moves = generateMoves(stateWith([[from, piece('q', 'queen', 'white', 'top')]]), from, OPEN);
    expect(moves.length).toBeGreaterThan(0);
  });
});

describe('cooldown', () => {
  it('a piece on cooldown cannot move', () => {
    const from: Square = { face: 'north', row: 4, col: 4 };
    const state = addCooldown(stateWith([[from, piece('r', 'rook', 'white', 'north')]]), ['r'], 5);
    expect(generateMoves(state, from, OPEN)).toEqual([]);
  });
});

describe('castling', () => {
  const king: Square = { face: 'north', row: 7, col: 4 };
  const kingRook: Square = { face: 'north', row: 7, col: 7 };
  const queenRook: Square = { face: 'north', row: 7, col: 0 };

  function castleState(extra: ReadonlyArray<[Square, Piece]> = []): GameState {
    return stateWith([
      [king, piece('K', 'king', 'white', 'north')],
      [kingRook, piece('R', 'rook', 'white', 'north')],
      ...extra,
    ]);
  }

  it('offers kingside castling when the path is clear and unmoved', () => {
    const m = generateMoves(castleState(), king, OPEN).find((move) => move.castling === 'kingside');
    expect(m?.to).toEqual({ face: 'north', row: 7, col: 6 });
  });

  it('offers queenside castling when the queenside path is clear', () => {
    const state = stateWith([
      [king, piece('K', 'king', 'white', 'north')],
      [queenRook, piece('R', 'rook', 'white', 'north')],
    ]);
    const m = generateMoves(state, king, OPEN).find((move) => move.castling === 'queenside');
    expect(m?.to).toEqual({ face: 'north', row: 7, col: 2 });
  });

  it('does not castle after the king has moved', () => {
    const state = stateWith([
      [king, { ...piece('K', 'king', 'white', 'north'), hasMoved: true }],
      [kingRook, piece('R', 'rook', 'white', 'north')],
    ]);
    expect(generateMoves(state, king, OPEN).some((m) => m.castling !== undefined)).toBe(false);
  });

  it('does not castle after the rook has moved', () => {
    const state = stateWith([
      [king, piece('K', 'king', 'white', 'north')],
      [kingRook, { ...piece('R', 'rook', 'white', 'north'), hasMoved: true }],
    ]);
    expect(generateMoves(state, king, OPEN).some((m) => m.castling !== undefined)).toBe(false);
  });

  it('does not castle through a blocked path', () => {
    const state = stateWith([
      [king, piece('K', 'king', 'white', 'north')],
      [kingRook, piece('R', 'rook', 'white', 'north')],
      [{ face: 'north', row: 7, col: 5 }, piece('B', 'bishop', 'white', 'north')],
    ]);
    expect(generateMoves(state, king, OPEN).some((m) => m.castling !== undefined)).toBe(false);
  });

  it('does not castle while in check', () => {
    const state = stateWith([
      [king, piece('K', 'king', 'white', 'north')],
      [kingRook, piece('R', 'rook', 'white', 'north')],
      [{ face: 'north', row: 0, col: 4 }, piece('r', 'rook', 'black', 'north')],
    ]);
    expect(generateMoves(state, king, OPEN).some((m) => m.castling !== undefined)).toBe(false);
  });
});

describe('en passant', () => {
  it('offers an en-passant capture after an adjacent pawn double-step', () => {
    const from: Square = { face: 'north', row: 4, col: 5 };
    const base = stateWith([
      [from, piece('bp', 'pawn', 'black', 'north')],
      [{ face: 'north', row: 4, col: 4 }, piece('wp', 'pawn', 'white', 'north')],
    ]);
    const state: GameState = { ...base, enPassantTarget: { face: 'north', row: 5, col: 4 } };
    const ep = generateMoves(state, from, OPEN).find((m) => m.enPassant === true);
    expect(ep?.to).toEqual({ face: 'north', row: 5, col: 4 });
  });
});

describe('Top/Bottom movement', () => {
  it('gives a Knight legal moves on the Top face', () => {
    const from: Square = { face: 'top', row: 4, col: 4 };
    const state = stateWith([[from, piece('kn', 'knight', 'white', 'top')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every((m) => m.to.face === 'top')).toBe(true);
  });

  it('slides a Rook inside the Bottom face and exits to a belt face', () => {
    const from: Square = { face: 'bottom', row: 3, col: 3 };
    const state = stateWith([[from, piece('rk', 'rook', 'white', 'bottom')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'bottom')).toBe(true);
    expect(moves.some((m) => m.to.face !== 'bottom')).toBe(true);
  });

  it('advances a pawn on the Top face', () => {
    const from: Square = { face: 'top', row: 6, col: 0 };
    const state = stateWith([[from, piece('pw', 'pawn', 'white', 'top')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top' && m.to.row === 5 && m.to.col === 0)).toBe(true);
  });
});

describe('Top/Bottom entry from the belt', () => {
  it('lets a White Rook slide down into Bottom once the kingdom is unlocked', () => {
    const from: Square = { face: 'north', row: 6, col: 0 };
    const state = stateWith([[from, piece('rk', 'rook', 'white', 'north')]]);
    state.kingdoms.bottom.movesMade = 14;
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'bottom' && m.to.row === 3 && m.to.col === 0)).toBe(
      true,
    );
  });

  it('blocks a White Rook crossing onto the opponent side of Bottom before unlock', () => {
    const from: Square = { face: 'north', row: 6, col: 0 };
    const state = stateWith([[from, piece('rk', 'rook', 'white', 'north')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'bottom')).toBe(false);
  });

  it('lets a Black Queen slide up into Top once the kingdom is unlocked', () => {
    const from: Square = { face: 'north', row: 1, col: 0 };
    const state = stateWith([[from, piece('q', 'queen', 'black', 'north')]]);
    state.kingdoms.top.movesMade = 14;
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top' && m.to.row === 3 && m.to.col === 0)).toBe(true);
  });

  it('lets a White Rook enter Top on its own side before the unlock', () => {
    const from: Square = { face: 'north', row: 0, col: 4 };
    const state = stateWith([[from, piece('rk', 'rook', 'white', 'north')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top' && m.to.row === 7 && m.to.col === 4)).toBe(true);
  });

  it('blocks a Black Rook from crossing onto the White side of Top before unlock', () => {
    const from: Square = { face: 'north', row: 0, col: 4 };
    const state = stateWith([[from, piece('rk', 'rook', 'black', 'north')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top')).toBe(false);
  });

  it('lets a Black Queen enter the Bottom on Black side before the unlock', () => {
    // Reported bug: black Queen on Ne1 could not step down into the Bottom.
    const from: Square = { face: 'north', row: 7, col: 4 };
    const state = stateWith([[from, piece('bq', 'queen', 'black', 'north')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'bottom' && m.to.row === 0 && m.to.col === 4)).toBe(
      true,
    );
  });
});

describe('Knight entry into Top/Bottom', () => {
  it('lets a Black Knight jump into Top once its edge rows are unlocked', () => {
    const from: Square = { face: 'north', row: 0, col: 3 };
    const state = stateWith([[from, piece('kn', 'knight', 'black', 'north')]]);
    state.kingdoms.top.movesMade = 14;
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top' && m.to.row === 6 && m.to.col === 4)).toBe(true);
  });

  it('keeps a White Knight out of Top before the edge unlock', () => {
    const from: Square = { face: 'north', row: 0, col: 3 };
    const state = stateWith([[from, piece('kw', 'knight', 'white', 'north')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top')).toBe(false);
  });

  it('forbids the reported Ng8 -> Te1 King grab on turn 2', () => {
    // Black Knight on ng8, White King on the Top face's e1.
    const from: Square = { face: 'north', row: 0, col: 6 };
    const state = stateWith([
      [from, piece('bn', 'knight', 'black', 'north')],
      [{ face: 'top', row: 7, col: 4 }, piece('wk', 'king', 'white', 'top')],
    ]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top')).toBe(false);
  });

  it('lets a White Knight into Top after the 14-board-move unlock', () => {
    const from: Square = { face: 'north', row: 0, col: 3 };
    const state = stateWith([[from, piece('kw', 'knight', 'white', 'north')]]);
    state.kingdoms.top.movesMade = 14;
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top')).toBe(true);
  });
});

describe('Top/Bottom backward-capture lock', () => {
  const rookFrom: Square = { face: 'top', row: 0, col: 3 };
  // top(0,3) UP exits onto south(0,4)
  const target: Square = { face: 'south', row: 0, col: 4 };

  it('blocks capturing backwards out of Top until both colours are in', () => {
    const state = stateWith([
      [rookFrom, piece('wr', 'rook', 'white', 'top')],
      [target, piece('bp', 'pawn', 'black', 'south')],
    ]);
    state.kingdoms.top.movesMade = 14; // same-side exit unlocked; backward lock still applies
    const moves = generateMoves(state, rookFrom, OPEN);
    expect(moves.some((m) => m.to.face === 'south')).toBe(false);
  });

  it('allows the backward capture once both colours are on Top/Bottom', () => {
    const state = stateWith([
      [rookFrom, piece('wr', 'rook', 'white', 'top')],
      [target, piece('bp', 'pawn', 'black', 'south')],
      [{ face: 'top', row: 5, col: 5 }, piece('bp2', 'pawn', 'black', 'top')],
    ]);
    state.kingdoms.top.movesMade = 14;
    const moves = generateMoves(state, rookFrom, OPEN);
    expect(moves.some((m) => m.to.face === 'south')).toBe(true);
  });
});

describe('same-colour-side entry (reported King breach)', () => {
  it('forbids the Black King Ne8 -> Te1 capture before the unlock', () => {
    const from: Square = { face: 'north', row: 0, col: 4 };
    const state = stateWith([
      [from, piece('bk', 'king', 'black', 'north')],
      [{ face: 'top', row: 7, col: 4 }, piece('wk', 'king', 'white', 'top')],
    ]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top')).toBe(false);
  });

  it('lets the Black King enter the Top once the kingdom is unlocked', () => {
    const from: Square = { face: 'north', row: 0, col: 4 };
    const state = stateWith([
      [from, piece('bk', 'king', 'black', 'north')],
      [{ face: 'top', row: 7, col: 4 }, piece('wk', 'king', 'white', 'top')],
    ]);
    state.kingdoms.top.movesMade = 14;
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'top')).toBe(true);
  });
});

describe('same-colour-side exit from Top/Bottom', () => {
  const from: Square = { face: 'bottom', row: 0, col: 4 };
  const whiteSide: Square = { face: 'north', row: 7, col: 4 };

  it('forbids a Black King on Bottom exiting onto the White side of the belt', () => {
    const state = stateWith([[from, piece('bk', 'king', 'black', 'bottom')]]);
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'north')).toBe(false);
  });

  it('allows the exit once the Bottom kingdom is unlocked', () => {
    const state = stateWith([[from, piece('bk', 'king', 'black', 'bottom')]]);
    state.kingdoms.bottom.movesMade = 14;
    const moves = generateMoves(state, from, OPEN);
    expect(moves.some((m) => m.to.face === 'north' && m.to.row === whiteSide.row)).toBe(true);
  });
});

describe('Top/Bottom rules (config overrides)', () => {
  // Earlier unlock: 5 board moves or 10 total plies instead of 14/80.
  const EARLY = { ...OPEN, knightEdgeUnlockBoardMoves: 5, knightEdgeUnlockTotalPlies: 10 };
  const dummyMove: Move = {
    pieceId: 'x',
    from: { face: 'north', row: 0, col: 0 },
    to: { face: 'north', row: 1, col: 0 },
    crossesFace: false,
  };

  function withPlies(state: GameState, plies: number): GameState {
    return { ...state, moveHistory: Array.from({ length: plies }, () => dummyMove) };
  }

  it('lets a Black Knight into the Top edge rows at the overridden board-move threshold', () => {
    const from: Square = { face: 'north', row: 0, col: 3 };
    const state = stateWith([[from, piece('kn', 'knight', 'black', 'north')]]);
    state.kingdoms.top.movesMade = 5;
    const moves = generateMoves(state, from, EARLY);
    expect(moves.some((m) => m.to.face === 'top' && m.to.row === 6)).toBe(true);
    // The default 14-board-move threshold keeps the same position closed.
    expect(generateMoves(state, from, OPEN).some((m) => m.to.face === 'top')).toBe(false);
  });

  it('keeps the Knight edge rows closed just below the overridden thresholds', () => {
    const from: Square = { face: 'north', row: 0, col: 3 };
    const state = stateWith([[from, piece('kn', 'knight', 'black', 'north')]]);
    state.kingdoms.top.movesMade = 4;
    const moves = generateMoves(state, from, EARLY);
    const outerRows = new Set([0, 1, 6, 7]);
    expect(moves.some((m) => m.to.face === 'top' && outerRows.has(m.to.row))).toBe(false);
  });

  it('opens the Knight edge rows at the overridden total-ply threshold', () => {
    const from: Square = { face: 'north', row: 0, col: 3 };
    const state = withPlies(
      stateWith([[from, piece('kn', 'knight', 'black', 'north')]]),
      10,
    );
    expect(
      generateMoves(state, from, EARLY).some((m) => m.to.face === 'top' && m.to.row === 6),
    ).toBe(true);
    // Still closed at 10 plies under the default 80-ply threshold.
    expect(generateMoves(state, from, OPEN).some((m) => m.to.face === 'top')).toBe(false);
  });

  it('lets White enter the Black side of Bottom immediately when sameSideEntryUntilUnlock is false', () => {
    const from: Square = { face: 'north', row: 6, col: 0 };
    const state = stateWith([[from, piece('rk', 'rook', 'white', 'north')]]);
    const openSides = { ...OPEN, sameSideEntryUntilUnlock: false };
    const moves = generateMoves(state, from, openSides);
    expect(moves.some((m) => m.to.face === 'bottom' && m.to.row === 0 && m.to.col === 0)).toBe(true);
    // The default same-side rule still blocks the opponent side of Bottom.
    expect(generateMoves(state, from, OPEN).some((m) => m.to.face === 'bottom')).toBe(false);
  });

  it('lets a Black King exit Bottom onto the White side when sameSideEntryUntilUnlock is false', () => {
    const from: Square = { face: 'bottom', row: 0, col: 4 };
    const state = stateWith([[from, piece('bk', 'king', 'black', 'bottom')]]);
    const openSides = { ...OPEN, sameSideEntryUntilUnlock: false };
    const moves = generateMoves(state, from, openSides);
    expect(moves.some((m) => m.to.face === 'north' && m.to.row === 7)).toBe(true);
  });

  it('opens the Bottom exit at the overridden board-move threshold', () => {
    const from: Square = { face: 'bottom', row: 0, col: 4 };
    const state = stateWith([[from, piece('bk', 'king', 'black', 'bottom')]]);
    state.kingdoms.bottom.movesMade = 5;
    const moves = generateMoves(state, from, EARLY);
    expect(moves.some((m) => m.to.face === 'north' && m.to.row === 7)).toBe(true);
  });

  it('allows a backward capture before both colours are in when backwardCaptureLock is false', () => {
    const rookFrom: Square = { face: 'top', row: 0, col: 3 };
    // top(0,3) UP exits onto south(0,4)
    const target: Square = { face: 'south', row: 0, col: 4 };
    const state = stateWith([
      [rookFrom, piece('wr', 'rook', 'white', 'top')],
      [target, piece('bp', 'pawn', 'black', 'south')],
    ]);
    state.kingdoms.top.movesMade = 14;
    const noLock = { ...OPEN, backwardCaptureLock: false };
    const moves = generateMoves(state, rookFrom, noLock);
    expect(moves.some((m) => m.to.face === 'south' && m.to.row === 0 && m.to.col === 4)).toBe(true);
    // The default backward-capture lock still forbids it with only White in.
    expect(generateMoves(state, rookFrom, OPEN).some((m) => m.to.face === 'south')).toBe(false);
  });
});
