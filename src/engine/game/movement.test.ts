import { describe, expect, it } from 'vitest';
import { createBlankGameState } from './state';
import {
  canCrossBoundary,
  canEnterTopBottom,
  KNIGHT_EDGE_UNLOCK_BOARD_MOVES,
  KNIGHT_EDGE_UNLOCK_TOTAL_PLIES,
  kingdomUnlocked,
  stepSquare,
} from './movement';
import type { GameState, Move, Piece } from './types';
import { DEFAULT_CONFIG } from './config';

describe('stepSquare (belt-restricted cross-face movement)', () => {
  it('moves inside a face without restriction', () => {
    const next = stepSquare({ face: 'north', row: 3, col: 3 }, 'RIGHT', DEFAULT_CONFIG);
    expect(next).toEqual({ face: 'north', row: 3, col: 4 });
  });

  it('crosses north -> east across the belt', () => {
    const next = stepSquare({ face: 'north', row: 3, col: 7 }, 'RIGHT', DEFAULT_CONFIG);
    expect(next).toEqual({ face: 'east', row: 3, col: 0 });
  });

  it('blocks north -> top (Top is isolated)', () => {
    const next = stepSquare({ face: 'north', row: 0, col: 3 }, 'UP', DEFAULT_CONFIG);
    expect(next).toBeNull();
  });

  it('blocks crossing off Top entirely', () => {
    // top right edge would wrap to east, but Top is isolated
    const next = stepSquare({ face: 'top', row: 3, col: 7 }, 'RIGHT', DEFAULT_CONFIG);
    expect(next).toBeNull();
  });
});

describe('Lock Rule', () => {
  it('kingdoms start locked', () => {
    const state = createBlankGameState();
    expect(kingdomUnlocked(state, 'north', DEFAULT_CONFIG)).toBe(false);
    expect(canCrossBoundary(state, 'north', 'east', DEFAULT_CONFIG)).toBe(false);
  });

  it('unlocks after a move is made inside the kingdom', () => {
    const state = createBlankGameState();
    state.kingdoms.north.movesMade = 1;
    state.kingdoms.east.movesMade = 1;
    expect(kingdomUnlocked(state, 'north', DEFAULT_CONFIG)).toBe(true);
    expect(canCrossBoundary(state, 'north', 'east', DEFAULT_CONFIG)).toBe(true);
  });

  it('lock rule can be disabled by config', () => {
    const state = createBlankGameState();
    const open = { ...DEFAULT_CONFIG, lockRuleEnabled: false };
    expect(kingdomUnlocked(state, 'north', open)).toBe(true);
  });
});

function stateWithPlies(n: number): GameState {
  const dummy: Move = {
    pieceId: 'x',
    from: { face: 'north', row: 0, col: 0 },
    to: { face: 'north', row: 1, col: 0 },
    crossesFace: false,
  };
  return { ...createBlankGameState(), moveHistory: Array.from({ length: n }, () => dummy) };
}

describe('Top/Bottom entry rule', () => {
  const whiteKnight: Piece = { id: 'wk', type: 'knight', owner: 'white', originKingdomId: 'north' };
  const blackKnight: Piece = { id: 'bk', type: 'knight', owner: 'black', originKingdomId: 'north' };
  const whiteRook: Piece = { id: 'wr', type: 'rook', owner: 'white', originKingdomId: 'north' };
  const blackRook: Piece = { id: 'br', type: 'rook', owner: 'black', originKingdomId: 'north' };
  const whitePawn: Piece = { id: 'wp', type: 'pawn', owner: 'white', originKingdomId: 'north' };

  it('lets White enter either Top or Bottom on its own rows', () => {
    const state = createBlankGameState();
    expect(canEnterTopBottom(state, whiteRook, { face: 'bottom', row: 7, col: 0 })).toBe(true);
    expect(canEnterTopBottom(state, whiteRook, { face: 'top', row: 7, col: 0 })).toBe(true);
    // The opponent (Black) side of either face stays closed until the unlock.
    expect(canEnterTopBottom(state, whiteRook, { face: 'top', row: 0, col: 0 })).toBe(false);
    expect(canEnterTopBottom(state, whiteRook, { face: 'bottom', row: 0, col: 0 })).toBe(false);
  });

  it('lets Black enter either Top or Bottom on its own rows', () => {
    const state = createBlankGameState();
    expect(canEnterTopBottom(state, blackRook, { face: 'top', row: 0, col: 0 })).toBe(true);
    expect(canEnterTopBottom(state, blackRook, { face: 'bottom', row: 0, col: 0 })).toBe(true);
    expect(canEnterTopBottom(state, blackRook, { face: 'top', row: 7, col: 0 })).toBe(false);
    expect(canEnterTopBottom(state, blackRook, { face: 'bottom', row: 7, col: 0 })).toBe(false);
  });

  it('never lets pawns enter Top or Bottom', () => {
    const state = createBlankGameState();
    expect(canEnterTopBottom(state, whitePawn, { face: 'top', row: 4, col: 0 })).toBe(false);
    expect(canEnterTopBottom(state, whitePawn, { face: 'bottom', row: 4, col: 0 })).toBe(false);
  });

  it('lets Knights enter the middle rows straight away', () => {
    const state = createBlankGameState();
    for (const row of [3, 4, 5]) {
      expect(canEnterTopBottom(state, whiteKnight, { face: 'top', row, col: 0 })).toBe(true);
      expect(canEnterTopBottom(state, blackKnight, { face: 'bottom', row, col: 0 })).toBe(true);
    }
  });

  it('lets a Knight enter only the middle rows before the unlock', () => {
    const state = createBlankGameState();
    for (const row of [3, 4, 5]) {
      expect(canEnterTopBottom(state, whiteKnight, { face: 'bottom', row, col: 0 })).toBe(true);
      expect(canEnterTopBottom(state, blackKnight, { face: 'top', row, col: 0 })).toBe(true);
    }
    // Edge rows are closed on BOTH sides until the 14/80 unlock.
    for (const row of [0, 1, 6, 7]) {
      expect(canEnterTopBottom(state, whiteKnight, { face: 'bottom', row, col: 0 })).toBe(false);
      expect(canEnterTopBottom(state, blackKnight, { face: 'top', row, col: 0 })).toBe(false);
    }
  });

  it('keeps Knights off the outer rows until 14 board moves or 80 total plies', () => {
    const early = stateWithPlies(13);
    for (const row of [0, 1, 6, 7]) {
      expect(canEnterTopBottom(early, whiteKnight, { face: 'top', row, col: 0 })).toBe(false);
    }
    const boardUnlocked = createBlankGameState();
    boardUnlocked.kingdoms.top.movesMade = KNIGHT_EDGE_UNLOCK_BOARD_MOVES;
    for (const row of [0, 1, 6, 7]) {
      expect(canEnterTopBottom(boardUnlocked, whiteKnight, { face: 'top', row, col: 0 })).toBe(true);
    }
    const totalUnlocked = stateWithPlies(KNIGHT_EDGE_UNLOCK_TOTAL_PLIES);
    for (const row of [0, 1, 6, 7]) {
      expect(canEnterTopBottom(totalUnlocked, whiteKnight, { face: 'top', row, col: 0 })).toBe(true);
    }
  });
});

describe('Top/Bottom entry rule (config overrides)', () => {
  const whiteKnight: Piece = { id: 'wk', type: 'knight', owner: 'white', originKingdomId: 'north' };
  const whiteRook: Piece = { id: 'wr', type: 'rook', owner: 'white', originKingdomId: 'north' };
  const blackRook: Piece = { id: 'br', type: 'rook', owner: 'black', originKingdomId: 'north' };
  const EARLY_UNLOCK = {
    ...DEFAULT_CONFIG,
    knightEdgeUnlockBoardMoves: 5,
    knightEdgeUnlockTotalPlies: 10,
  };

  it('opens the Knight edge rows earlier with overridden unlock thresholds', () => {
    const state = createBlankGameState();
    state.kingdoms.top.movesMade = 5;
    for (const row of [0, 1, 6, 7]) {
      expect(
        canEnterTopBottom(state, whiteKnight, { face: 'top', row, col: 0 }, EARLY_UNLOCK),
      ).toBe(true);
      // The default 14/80 thresholds still keep the same position closed.
      expect(canEnterTopBottom(state, whiteKnight, { face: 'top', row, col: 0 })).toBe(false);
    }
  });

  it('opens the Knight edge rows at the overridden total-ply threshold, not before', () => {
    const early = stateWithPlies(9);
    expect(
      canEnterTopBottom(early, whiteKnight, { face: 'top', row: 0, col: 0 }, EARLY_UNLOCK),
    ).toBe(false);
    const unlocked = stateWithPlies(10);
    expect(
      canEnterTopBottom(unlocked, whiteKnight, { face: 'top', row: 0, col: 0 }, EARLY_UNLOCK),
    ).toBe(true);
  });

  it('allows any row immediately when sameSideEntryUntilUnlock is false', () => {
    const openSides = { ...DEFAULT_CONFIG, sameSideEntryUntilUnlock: false };
    const state = createBlankGameState();
    // White may enter the opponent (Black) side of its Bottom face at once…
    expect(canEnterTopBottom(state, whiteRook, { face: 'bottom', row: 0, col: 0 }, openSides)).toBe(
      true,
    );
    // …whereas the default same-side rule still forbids it.
    expect(canEnterTopBottom(state, whiteRook, { face: 'bottom', row: 0, col: 0 })).toBe(false);
    // With the rule off, either face is open on any row.
    expect(canEnterTopBottom(state, whiteRook, { face: 'top', row: 0, col: 0 }, openSides)).toBe(
      true,
    );
  });

  it('allows the opponent side for Black too when sameSideEntryUntilUnlock is false', () => {
    const openSides = { ...DEFAULT_CONFIG, sameSideEntryUntilUnlock: false };
    const state = createBlankGameState();
    expect(canEnterTopBottom(state, blackRook, { face: 'top', row: 7, col: 0 }, openSides)).toBe(
      true,
    );
    expect(canEnterTopBottom(state, blackRook, { face: 'top', row: 7, col: 0 })).toBe(false);
    expect(canEnterTopBottom(state, blackRook, { face: 'bottom', row: 7, col: 0 }, openSides)).toBe(
      true,
    );
  });
});
