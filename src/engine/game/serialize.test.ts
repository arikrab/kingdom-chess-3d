import { describe, expect, it } from 'vitest';
import { GAME_STATE_VERSION, deserializeGameState, serializeGameState } from './serialize';
import { createBlankGameState } from './state';

describe('serialization', () => {
  it('round-trips a blank state', () => {
    const state = createBlankGameState('SUDDEN_DEATH_ALL_KINGS');
    expect(deserializeGameState(serializeGameState(state))).toEqual(state);
  });

  it('round-trips the tie-break flag', () => {
    const state = createBlankGameState('SUDDEN_DEATH_FIRST_KING');
    state.tieBreakActive = true;
    expect(deserializeGameState(serializeGameState(state))).toEqual(state);
  });

  it('uses version 2 and rejects the old version 1 payload', () => {
    expect(GAME_STATE_VERSION).toBe(2);
    expect(() => deserializeGameState(JSON.stringify({ version: 1 }))).toThrow();
  });

  it('rejects an unsupported version', () => {
    expect(() => deserializeGameState(JSON.stringify({ version: 99 }))).toThrow();
  });

  it('rejects non-object JSON', () => {
    expect(() => deserializeGameState('42')).toThrow();
  });
});
