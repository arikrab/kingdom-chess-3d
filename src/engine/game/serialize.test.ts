import { describe, expect, it } from 'vitest';
import { deserializeGameState, serializeGameState } from './serialize';
import { createBlankGameState } from './state';

describe('serialization', () => {
  it('round-trips a blank state', () => {
    const state = createBlankGameState('SUDDEN_DEATH_ALL_KINGS');
    expect(deserializeGameState(serializeGameState(state))).toEqual(state);
  });

  it('rejects an unsupported version', () => {
    expect(() => deserializeGameState(JSON.stringify({ version: 99 }))).toThrow();
  });

  it('rejects non-object JSON', () => {
    expect(() => deserializeGameState('42')).toThrow();
  });
});
