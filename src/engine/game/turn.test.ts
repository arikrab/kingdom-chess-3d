import { describe, expect, it } from 'vitest';
import { advanceTurn, otherPlayer } from './turn';
import { createBlankGameState } from './state';

describe('turn cycle', () => {
  it('white -> black keeps the cycle index', () => {
    const next = advanceTurn(createBlankGameState());
    expect(next.activePlayer).toBe('black');
    expect(next.turnCycleIndex).toBe(0);
  });

  it('black -> white completes a White+Black cycle', () => {
    let state = createBlankGameState();
    state = advanceTurn(state); // white's move
    state = advanceTurn(state); // black's move
    expect(state.activePlayer).toBe('white');
    expect(state.turnCycleIndex).toBe(1);
  });

  it('otherPlayer flips colours', () => {
    expect(otherPlayer('white')).toBe('black');
    expect(otherPlayer('black')).toBe('white');
  });
});
