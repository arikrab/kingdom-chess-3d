import { describe, expect, it } from 'vitest';
import { addCooldown, cooldownFor, isOnCooldown } from './cooldown';
import { createBlankGameState } from './state';
import { advanceTurn, otherPlayer } from './turn';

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

describe('cooldown ticking in advanceTurn', () => {
  it('decrements once per completed cycle and expires', () => {
    let state = addCooldown(createBlankGameState(), ['p1'], 3);

    state = advanceTurn(state); // White's move — no tick
    expect(cooldownFor(state, 'p1')).toBe(3);
    expect(state.turnCycleIndex).toBe(0);

    state = advanceTurn(state); // Black's move — cycle completes
    expect(cooldownFor(state, 'p1')).toBe(2);
    expect(state.turnCycleIndex).toBe(1);

    state = advanceTurn(state);
    state = advanceTurn(state);
    expect(cooldownFor(state, 'p1')).toBe(1);

    state = advanceTurn(state);
    state = advanceTurn(state);
    expect(cooldownFor(state, 'p1')).toBe(0);
    expect(isOnCooldown(state, 'p1')).toBe(false);
    expect(state.cooldowns).toHaveLength(0);
  });
});
