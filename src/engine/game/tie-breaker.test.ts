import { describe, expect, it } from 'vitest';
import { resolveTieBreaker } from './tie-breaker';

const base = { whiteScore: 3, blackScore: 3, whiteKings: 2, blackKings: 2 } as const;

describe('resolveTieBreaker', () => {
  it('is undecided before 3-3', () => {
    expect(resolveTieBreaker({ ...base, whiteScore: 4, mode: 'DRAW' })).toBe('UNDECIDED');
  });

  it('DRAW mode returns a draw at 3-3', () => {
    expect(resolveTieBreaker({ ...base, mode: 'DRAW' })).toBe('DRAW');
  });

  it('sudden death is undecided while both sides still have kings', () => {
    expect(resolveTieBreaker({ ...base, mode: 'SUDDEN_DEATH_ALL_KINGS' })).toBe('UNDECIDED');
    expect(resolveTieBreaker({ ...base, mode: 'SUDDEN_DEATH_FIRST_KING' })).toBe('UNDECIDED');
  });

  it('a side with no kings loses immediately at 3-3', () => {
    expect(
      resolveTieBreaker({ ...base, mode: 'SUDDEN_DEATH_ALL_KINGS', whiteKings: 0 }),
    ).toBe('BLACK_WINS');
    expect(
      resolveTieBreaker({ ...base, mode: 'SUDDEN_DEATH_ALL_KINGS', blackKings: 0 }),
    ).toBe('WHITE_WINS');
  });

  it('both at zero kings is a draw', () => {
    expect(
      resolveTieBreaker({
        ...base,
        mode: 'SUDDEN_DEATH_FIRST_KING',
        whiteKings: 0,
        blackKings: 0,
      }),
    ).toBe('DRAW');
  });
});
