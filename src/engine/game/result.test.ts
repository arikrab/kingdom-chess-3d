import { describe, expect, it } from 'vitest';
import { createBlankGameState } from './state';
import { agreeDraw, resign } from './result';
import type { GameState } from './types';

function playing(): GameState {
  return { ...createBlankGameState('DRAW'), status: 'PLAYING' };
}

describe('resign', () => {
  it('awards the win to the opponent', () => {
    const next = resign(playing(), 'white');
    expect(next.status).toBe('WON');
    expect(next.winner).toBe('black');
    expect(next.isDraw).toBe(false);
  });

  it('does not override an already-finished game', () => {
    const finished: GameState = { ...playing(), status: 'WON', winner: 'white' };
    expect(resign(finished, 'white')).toBe(finished);
  });
});

describe('agreeDraw', () => {
  it('ends the game as a draw', () => {
    const next = agreeDraw(playing());
    expect(next.status).toBe('DRAW');
    expect(next.isDraw).toBe(true);
    expect(next.winner).toBeNull();
  });

  it('does not override an already-finished game', () => {
    const finished: GameState = { ...playing(), status: 'WON', winner: 'white' };
    expect(agreeDraw(finished)).toBe(finished);
  });
});
