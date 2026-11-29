import { describe, expect, it } from 'vitest';
import type { FaceId, Square } from '../types';
import { withPiece } from './board';
import { DEFAULT_CONFIG } from './config';
import type { GameConfig } from './config';
import { cooldownFor } from './cooldown';
import { createBlankGameState } from './state';
import type { CapturedKingRecord, GameState, Kingdom, Piece, PlayerColor } from './types';
import { resolveAfterMove } from './win';

function kingdom(face: FaceId, winner: PlayerColor | null): Kingdom {
  return { faceId: face, state: winner === null ? 'CONTESTED' : 'WON', winner, movesMade: 0 };
}

const WHITE_WINS_3: readonly Kingdom[] = [
  kingdom('north', 'white'),
  kingdom('south', 'white'),
  kingdom('east', 'white'),
];

const BLACK_WINS_3: readonly Kingdom[] = [
  kingdom('west', 'black'),
  kingdom('top', 'black'),
  kingdom('bottom', 'black'),
];

interface StateOptions {
  readonly board?: ReadonlyArray<readonly [Square, Piece]>;
  readonly kingdoms?: ReadonlyArray<Kingdom>;
  readonly activePlayer?: PlayerColor;
  readonly turnCycleIndex?: number;
  readonly tieBreakActive?: boolean;
  readonly cooldowns?: GameState['cooldowns'];
}

function makeState(options: StateOptions = {}): GameState {
  const base = createBlankGameState('DRAW');
  let board = base.board;
  for (const [square, piece] of options.board ?? []) board = withPiece(board, square, piece);
  const kingdoms = base.kingdoms;
  for (const k of options.kingdoms ?? []) kingdoms[k.faceId] = k;
  return {
    ...base,
    status: 'PLAYING',
    ...(options.activePlayer !== undefined ? { activePlayer: options.activePlayer } : {}),
    ...(options.turnCycleIndex !== undefined ? { turnCycleIndex: options.turnCycleIndex } : {}),
    ...(options.tieBreakActive !== undefined ? { tieBreakActive: options.tieBreakActive } : {}),
    ...(options.cooldowns !== undefined ? { cooldowns: options.cooldowns } : {}),
    board,
    kingdoms,
  };
}

function config(overrides: Partial<GameConfig> = {}): GameConfig {
  return { ...DEFAULT_CONFIG, ...overrides };
}

const whiteRook: Piece = { id: 'wr', type: 'rook', owner: 'white', originKingdomId: 'north' };
const blackKingNorth: Piece = {
  id: 'bkn',
  type: 'king',
  owner: 'black',
  originKingdomId: 'north',
  homeKingdomId: 'north',
};

describe('king capture → kingdom point', () => {
  it('wins the kingdom, records the capture and cools origin pieces (guest exception)', () => {
    const state = makeState({
      activePlayer: 'white',
      turnCycleIndex: 3,
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'north', row: 5, col: 5 }, { id: 'bn', type: 'knight', owner: 'black', originKingdomId: 'north' }],
        [{ face: 'north', row: 6, col: 6 }, { id: 'wb', type: 'bishop', owner: 'white', originKingdomId: 'north' }],
        [{ face: 'north', row: 2, col: 2 }, { id: 'bp-home', type: 'pawn', owner: 'black', originKingdomId: 'north' }],
        [{ face: 'east', row: 2, col: 2 }, { id: 'bp-guest', type: 'pawn', owner: 'black', originKingdomId: 'north' }],
        [
          { face: 'east', row: 0, col: 0 },
          { id: 'bk-guest', type: 'king', owner: 'black', originKingdomId: 'north', homeKingdomId: 'east' },
        ],
        [{ face: 'south', row: 0, col: 0 }, { id: 'bs', type: 'rook', owner: 'black', originKingdomId: 'south' }],
      ],
    });

    const next = resolveAfterMove(state, config(), blackKingNorth);

    expect(next.capturedKings).toEqual([
      {
        kingPieceId: 'bkn',
        kingOwner: 'black',
        homeKingdomId: 'north',
        capturedBy: 'white',
        atTurnCycle: 3,
      } satisfies CapturedKingRecord,
    ]);
    expect(next.kingdoms.north).toMatchObject({ state: 'WON', winner: 'white' });
    expect(next.kingdoms.east.state).toBe('CONTESTED');

    // Every remaining piece of the won kingdom is cooled for 5 cycles…
    expect(cooldownFor(next, 'wr')).toBe(5);
    expect(cooldownFor(next, 'bn')).toBe(5);
    expect(cooldownFor(next, 'wb')).toBe(5);
    expect(cooldownFor(next, 'bp-home')).toBe(5);
    // …except guest Pawns and Kings standing outside the home kingdom.
    expect(cooldownFor(next, 'bp-guest')).toBe(0);
    expect(cooldownFor(next, 'bk-guest')).toBe(0);
    // Other kingdoms' pieces are untouched.
    expect(cooldownFor(next, 'bs')).toBe(0);

    // 1-0 is not a match win.
    expect(next.status).toBe('PLAYING');
    expect(next.winner).toBeNull();
    expect(next.isDraw).toBe(false);
  });

  it('skips the post-win cooldown when cooldownAppliesToPieces is false', () => {
    const state = makeState({
      activePlayer: 'white',
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'north', row: 5, col: 5 }, { id: 'bn', type: 'knight', owner: 'black', originKingdomId: 'north' }],
        [{ face: 'south', row: 0, col: 0 }, { id: 'bs', type: 'rook', owner: 'black', originKingdomId: 'south' }],
      ],
    });

    const next = resolveAfterMove(state, config({ cooldownAppliesToPieces: false }), blackKingNorth);

    expect(next.kingdoms.north).toMatchObject({ state: 'WON', winner: 'white' });
    expect(next.cooldowns).toHaveLength(0);
    expect(next.capturedKings).toHaveLength(1);
  });

  it('capturing an already-won battle King changes nothing but still records it', () => {
    const state = makeState({
      activePlayer: 'white',
      turnCycleIndex: 4,
      kingdoms: [kingdom('north', 'white')],
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'north', row: 5, col: 5 }, { id: 'bn', type: 'knight', owner: 'black', originKingdomId: 'north' }],
        [{ face: 'south', row: 0, col: 0 }, { id: 'bs', type: 'rook', owner: 'black', originKingdomId: 'south' }],
      ],
    });
    const battleKing: Piece = { ...blackKingNorth, isBattleKing: true };

    const next = resolveAfterMove(state, config(), battleKing);

    expect(next.kingdoms.north).toMatchObject({ state: 'WON', winner: 'white' });
    expect(next.cooldowns).toHaveLength(0);
    expect(next.capturedKings).toEqual([
      { kingPieceId: 'bkn', kingOwner: 'black', homeKingdomId: 'north', capturedBy: 'white', atTurnCycle: 4 },
    ]);
    expect(next.status).toBe('PLAYING');
  });
});

describe('match win', () => {
  it('first to 4 of 6 kingdoms wins', () => {
    const whiteWins = makeState({
      activePlayer: 'black',
      board: [[{ face: 'north', row: 0, col: 0 }, whiteRook]],
      kingdoms: [
        kingdom('north', 'white'),
        kingdom('south', 'white'),
        kingdom('east', 'white'),
        kingdom('west', 'white'),
      ],
    });
    const next = resolveAfterMove(whiteWins, config(), null);
    expect(next.status).toBe('WON');
    expect(next.winner).toBe('white');
    expect(next.isDraw).toBe(false);

    const blackWins = makeState({
      activePlayer: 'white',
      board: [[{ face: 'north', row: 0, col: 0 }, { id: 'br', type: 'rook', owner: 'black', originKingdomId: 'south' }]],
      kingdoms: [
        kingdom('north', 'black'),
        kingdom('south', 'black'),
        kingdom('east', 'black'),
        kingdom('west', 'black'),
      ],
    });
    const blackNext = resolveAfterMove(blackWins, config(), null);
    expect(blackNext.status).toBe('WON');
    expect(blackNext.winner).toBe('black');
  });

  it('a 3-3 tie in DRAW mode ends the game in a draw', () => {
    const state = makeState({
      activePlayer: 'white',
      kingdoms: [...WHITE_WINS_3, ...BLACK_WINS_3],
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'south', row: 0, col: 0 }, { id: 'bs', type: 'rook', owner: 'black', originKingdomId: 'south' }],
      ],
    });

    const next = resolveAfterMove(state, config({ tieBreakerMode: 'DRAW' }), null);

    expect(next.status).toBe('DRAW');
    expect(next.isDraw).toBe(true);
    expect(next.winner).toBeNull();
    expect(next.tieBreakActive).toBeUndefined();
  });

  it.each(['SUDDEN_DEATH_FIRST_KING', 'SUDDEN_DEATH_ALL_KINGS'] as const)(
    'a 3-3 tie in %s keeps playing and activates the tie-break',
    (mode) => {
      const state = makeState({
        activePlayer: 'white',
        kingdoms: [...WHITE_WINS_3, ...BLACK_WINS_3],
        board: [
          [{ face: 'north', row: 0, col: 0 }, whiteRook],
          [{ face: 'north', row: 1, col: 0 }, { id: 'wk', type: 'king', owner: 'white', originKingdomId: 'north', homeKingdomId: 'north' }],
          [{ face: 'south', row: 0, col: 0 }, { id: 'bk', type: 'king', owner: 'black', originKingdomId: 'south', homeKingdomId: 'south' }],
        ],
      });

      const next = resolveAfterMove(state, config({ tieBreakerMode: mode }), null);

      expect(next.status).toBe('PLAYING');
      expect(next.tieBreakActive).toBe(true);
      expect(next.winner).toBeNull();
      expect(next.isDraw).toBe(false);
    },
  );

  it('a side with zero Kings loses immediately when 3-3 is reached', () => {
    const state = makeState({
      activePlayer: 'white',
      kingdoms: [...WHITE_WINS_3, ...BLACK_WINS_3],
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'north', row: 1, col: 0 }, { id: 'wk', type: 'king', owner: 'white', originKingdomId: 'north', homeKingdomId: 'north' }],
      ],
    });
    const lastBlackKing: Piece = {
      id: 'bk-last',
      type: 'king',
      owner: 'black',
      originKingdomId: 'west',
      homeKingdomId: 'west',
      isBattleKing: true,
    };

    const next = resolveAfterMove(state, config({ tieBreakerMode: 'SUDDEN_DEATH_ALL_KINGS' }), lastBlackKing);

    expect(next.status).toBe('WON');
    expect(next.winner).toBe('white');
  });

  it('both sides at zero Kings at 3-3 is a draw', () => {
    const state = makeState({
      activePlayer: 'white',
      kingdoms: [...WHITE_WINS_3, ...BLACK_WINS_3],
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'south', row: 0, col: 0 }, { id: 'bs', type: 'rook', owner: 'black', originKingdomId: 'south' }],
      ],
    });
    const lastBlackKing: Piece = {
      id: 'bk-last',
      type: 'king',
      owner: 'black',
      originKingdomId: 'west',
      homeKingdomId: 'west',
      isBattleKing: true,
    };

    const next = resolveAfterMove(state, config({ tieBreakerMode: 'SUDDEN_DEATH_ALL_KINGS' }), lastBlackKing);

    expect(next.status).toBe('DRAW');
    expect(next.isDraw).toBe(true);
    expect(next.winner).toBeNull();
  });

  it('SUDDEN_DEATH_FIRST_KING: the next King capture after 3-3 wins', () => {
    const battleKing: Piece = {
      id: 'bk-west',
      type: 'king',
      owner: 'black',
      originKingdomId: 'west',
      homeKingdomId: 'west',
      isBattleKing: true,
    };
    const state = makeState({
      activePlayer: 'white',
      tieBreakActive: true,
      kingdoms: [...WHITE_WINS_3, ...BLACK_WINS_3],
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'north', row: 1, col: 0 }, { id: 'wk', type: 'king', owner: 'white', originKingdomId: 'north', homeKingdomId: 'north' }],
        [{ face: 'south', row: 0, col: 0 }, { id: 'bk2', type: 'king', owner: 'black', originKingdomId: 'south', homeKingdomId: 'south' }],
      ],
    });

    const next = resolveAfterMove(state, config({ tieBreakerMode: 'SUDDEN_DEATH_FIRST_KING' }), battleKing);

    expect(next.status).toBe('WON');
    expect(next.winner).toBe('white');
    expect(next.isDraw).toBe(false);
  });

  it('the capture that first reaches 3-3 does not itself win in FIRST_KING mode', () => {
    const battleKing: Piece = {
      id: 'bk-west',
      type: 'king',
      owner: 'black',
      originKingdomId: 'west',
      homeKingdomId: 'west',
      isBattleKing: true,
    };
    const state = makeState({
      activePlayer: 'white',
      kingdoms: [...WHITE_WINS_3, ...BLACK_WINS_3],
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'north', row: 1, col: 0 }, { id: 'wk', type: 'king', owner: 'white', originKingdomId: 'north', homeKingdomId: 'north' }],
        [{ face: 'south', row: 0, col: 0 }, { id: 'bk2', type: 'king', owner: 'black', originKingdomId: 'south', homeKingdomId: 'south' }],
      ],
    });

    const next = resolveAfterMove(state, config({ tieBreakerMode: 'SUDDEN_DEATH_FIRST_KING' }), battleKing);

    expect(next.status).toBe('PLAYING');
    expect(next.tieBreakActive).toBe(true);
    expect(next.winner).toBeNull();
  });

  it('SUDDEN_DEATH_ALL_KINGS: plays on until a side runs out of Kings', () => {
    const whitePieces: ReadonlyArray<readonly [Square, Piece]> = [
      [{ face: 'north', row: 0, col: 0 }, whiteRook],
      [{ face: 'north', row: 1, col: 0 }, { id: 'wk', type: 'king', owner: 'white', originKingdomId: 'north', homeKingdomId: 'north' }],
    ];
    const mode = config({ tieBreakerMode: 'SUDDEN_DEATH_ALL_KINGS' });

    // Black loses one of its two Kings — the game plays on.
    const afterFirst = resolveAfterMove(
      makeState({
        activePlayer: 'white',
        tieBreakActive: true,
        kingdoms: [...WHITE_WINS_3, ...BLACK_WINS_3],
        board: [
          ...whitePieces,
          [{ face: 'south', row: 0, col: 1 }, { id: 'bk2', type: 'king', owner: 'black', originKingdomId: 'south', homeKingdomId: 'south' }],
        ],
      }),
      mode,
      { id: 'bk1', type: 'king', owner: 'black', originKingdomId: 'south', homeKingdomId: 'south', isBattleKing: true },
    );
    expect(afterFirst.status).toBe('PLAYING');
    expect(afterFirst.tieBreakActive).toBe(true);
    expect(afterFirst.winner).toBeNull();

    // Black loses its last King — White wins.
    const afterSecond = resolveAfterMove(
      makeState({
        activePlayer: 'white',
        tieBreakActive: true,
        kingdoms: [...WHITE_WINS_3, ...BLACK_WINS_3],
        board: [...whitePieces],
      }),
      mode,
      { id: 'bk2', type: 'king', owner: 'black', originKingdomId: 'south', homeKingdomId: 'south', isBattleKing: true },
    );
    expect(afterSecond.status).toBe('WON');
    expect(afterSecond.winner).toBe('white');
  });
});

describe('stalemate', () => {
  it('a side to move with no pieces is stalemated (draw)', () => {
    const state = makeState({
      activePlayer: 'white',
      board: [[{ face: 'north', row: 0, col: 0 }, whiteRook]],
    });

    const next = resolveAfterMove(state, config(), null);

    expect(next.status).toBe('DRAW');
    expect(next.isDraw).toBe(true);
    expect(next.winner).toBeNull();
  });

  it('a fully cooled side to move is stalemated', () => {
    const state = makeState({
      activePlayer: 'white',
      board: [
        [{ face: 'north', row: 0, col: 0 }, whiteRook],
        [{ face: 'south', row: 0, col: 0 }, { id: 'br', type: 'rook', owner: 'black', originKingdomId: 'south' }],
      ],
      cooldowns: [{ pieceId: 'br', remainingCycles: 3 }],
    });

    const next = resolveAfterMove(state, config(), null);

    expect(next.status).toBe('DRAW');
    expect(next.isDraw).toBe(true);
  });

  it('does not stalemate when the move already ended the game', () => {
    const state = makeState({
      activePlayer: 'white',
      kingdoms: [
        kingdom('north', 'white'),
        kingdom('south', 'white'),
        kingdom('east', 'white'),
        kingdom('west', 'white'),
      ],
      board: [[{ face: 'north', row: 0, col: 0 }, whiteRook]],
    });

    const next = resolveAfterMove(state, config(), null);

    expect(next.status).toBe('WON');
    expect(next.winner).toBe('white');
    expect(next.isDraw).toBe(false);
  });
});
