import { describe, expect, it } from 'vitest';
import { addCooldown, advanceCooldowns, cooldownFor, isOnCooldown } from './cooldown';
import { createBlankGameState } from './state';

describe('cooldowns', () => {
  it('adds a cooldown', () => {
    const state = addCooldown(createBlankGameState(), ['p1', 'p2'], 5);
    expect(cooldownFor(state, 'p1')).toBe(5);
    expect(isOnCooldown(state, 'p2')).toBe(true);
    expect(cooldownFor(state, 'p3')).toBe(0);
  });

  it('decrements per cycle and expires', () => {
    let state = addCooldown(createBlankGameState(), ['p1'], 2);
    state = advanceCooldowns(state);
    expect(cooldownFor(state, 'p1')).toBe(1);
    state = advanceCooldowns(state);
    expect(cooldownFor(state, 'p1')).toBe(0);
    expect(isOnCooldown(state, 'p1')).toBe(false);
  });
});
