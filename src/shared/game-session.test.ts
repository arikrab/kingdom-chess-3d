import { describe, expect, it } from 'vitest';
import { createBlankGameState } from '../engine';
import type { GameState } from '../engine';
import { createSession, remainingMs, resignPlayer, agreeDrawSession, abandonPlayer, attemptMove, tick } from './game-session';

const T0 = 1_700_000_000_000;

function session(timeControl: 'blitz-5' | 'rapid-10' | 'rapid-15-10' = 'blitz-5') {
  return createSession({
    id: 'g1',
    whiteId: 'w',
    blackId: 'b',
    timeControl,
    now: T0,
  });
}

/** Minimal custom position: a lone white pawn one step from promotion. */
function promotionState(): GameState {
  const blank = createBlankGameState('DRAW');
  return {
    ...blank,
    status: 'PLAYING',
    activePlayer: 'white',
    board: {
      'north:1:0': { id: 'wp1', type: 'pawn', owner: 'white', originKingdomId: 'north' },
      'north:7:7': { id: 'wk1', type: 'king', owner: 'white', originKingdomId: 'north' },
      'north:0:7': { id: 'bk1', type: 'king', owner: 'black', originKingdomId: 'north' },
    },
  };
}

describe('game-session — setup', () => {
  it('starts playing with full clocks and White to move', () => {
    const s = session();
    expect(s.status).toBe('playing');
    expect(s.state.activePlayer).toBe('white');
    expect(s.state.status).toBe('PLAYING');
    expect(s.whiteMs).toBe(300_000);
    expect(s.blackMs).toBe(300_000);
    expect(s.lastTickAt).toBe(T0);
  });

  it('uses the time control increment', () => {
    const s = session('rapid-15-10');
    expect(s.whiteMs).toBe(900_000);
    expect(s.incrementMs).toBe(10_000);
  });
});

describe('game-session — moves & clocks', () => {
  it('applies a legal move, flips the turn and deducts the mover clock', () => {
    const s = session();
    const result = attemptMove(
      s,
      'w',
      { from: { face: 'north', row: 6, col: 0 }, to: { face: 'north', row: 4, col: 0 } },
      T0 + 1_000,
    );
    expect(result.ok).toBe(true);
    expect(result.ended).toBeNull();
    expect(s.state.moveHistory).toHaveLength(1);
    expect(s.state.activePlayer).toBe('black');
    expect(s.whiteMs).toBe(299_000);
    expect(s.blackMs).toBe(300_000);
    expect(s.lastTickAt).toBe(T0 + 1_000);
  });

  it('adds the increment to the player who moved', () => {
    const s = session('rapid-15-10');
    attemptMove(
      s,
      'w',
      { from: { face: 'north', row: 6, col: 0 }, to: { face: 'north', row: 4, col: 0 } },
      T0 + 2_000,
    );
    expect(s.whiteMs).toBe(900_000 - 2_000 + 10_000);
  });

  it('counts down the active clock and freezes the waiting one', () => {
    const s = session();
    attemptMove(
      s,
      'w',
      { from: { face: 'north', row: 6, col: 0 }, to: { face: 'north', row: 4, col: 0 } },
      T0 + 1_000,
    );
    expect(remainingMs(s, 'black', T0 + 6_000)).toBe(295_000);
    expect(remainingMs(s, 'white', T0 + 6_000)).toBe(299_000);
  });

  it('rejects moves from the wrong player', () => {
    const s = session();
    const result = attemptMove(
      s,
      'b',
      { from: { face: 'north', row: 1, col: 0 }, to: { face: 'north', row: 3, col: 0 } },
      T0 + 500,
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('not-your-turn');
  });

  it('rejects unknown players and illegal moves', () => {
    const s = session();
    expect(
      attemptMove(s, 'stranger', { from: { face: 'north', row: 6, col: 0 }, to: { face: 'north', row: 4, col: 0 } }, T0 + 100).reason,
    ).toBe('unknown-player');
    expect(
      attemptMove(s, 'w', { from: { face: 'north', row: 6, col: 0 }, to: { face: 'north', row: 6, col: 1 } }, T0 + 100).reason,
    ).toBe('illegal');
    expect(
      attemptMove(s, 'w', { from: { face: 'north', row: 5, col: 0 }, to: { face: 'north', row: 4, col: 0 } }, T0 + 100).reason,
    ).toBe('no-piece');
  });

  it('requires a promotion choice and applies it', () => {
    const s = createSession({
      id: 'g2',
      whiteId: 'w',
      blackId: 'b',
      timeControl: 'blitz-5',
      now: T0,
      state: promotionState(),
    });
    const to = { face: 'north' as const, row: 0, col: 0 };
    expect(attemptMove(s, 'w', { from: { face: 'north', row: 1, col: 0 }, to }, T0 + 100).reason).toBe(
      'promotion-required',
    );
    const result = attemptMove(
      s,
      'w',
      { from: { face: 'north', row: 1, col: 0 }, to, promotion: 'queen' },
      T0 + 200,
    );
    expect(result.ok).toBe(true);
    expect(s.state.board['north:0:0']?.type).toBe('queen');
  });
});

describe('game-session — endings', () => {
  it('resigning hands the win to the opponent', () => {
    const s = session();
    const end = resignPlayer(s, 'b', T0 + 500);
    expect(end).toEqual({ winner: 'white', reason: 'resign' });
    expect(s.status).toBe('finished');
    expect(s.endWinner).toBe('white');
    expect(s.endReason).toBe('resign');
    expect(attemptMove(s, 'w', { from: { face: 'north', row: 6, col: 0 }, to: { face: 'north', row: 4, col: 0 } }, T0 + 600).reason).toBe(
      'game-over',
    );
  });

  it('agrees a draw', () => {
    const s = session();
    expect(agreeDrawSession(s, T0 + 500)).toEqual({ winner: null, reason: 'draw' });
    expect(s.state.status).toBe('DRAW');
  });

  it('forfeits a disconnected player', () => {
    const s = session();
    expect(abandonPlayer(s, 'w', T0 + 60_000)).toEqual({ winner: 'black', reason: 'abandon' });
  });

  it('flags the active player on timeout', () => {
    const s = session();
    const end = tick(s, T0 + 300_001);
    expect(end).toEqual({ winner: 'black', reason: 'timeout' });
    expect(s.whiteMs).toBe(0);
    expect(s.status).toBe('finished');
  });

  it('rejects a move that arrives after the flag falls', () => {
    const s = session();
    const result = attemptMove(
      s,
      'w',
      { from: { face: 'north', row: 6, col: 0 }, to: { face: 'north', row: 4, col: 0 } },
      T0 + 300_001,
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('timeout');
    expect(result.ended).toEqual({ winner: 'black', reason: 'timeout' });
  });

  it('does not tick before the clock runs out', () => {
    const s = session();
    expect(tick(s, T0 + 299_999)).toBeNull();
    expect(s.status).toBe('playing');
  });
});
