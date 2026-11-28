import { describe, expect, it } from 'vitest';
import { createBlankGameState } from './state';
import { canCrossBoundary, kingdomUnlocked, stepSquare } from './movement';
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
