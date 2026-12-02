import { describe, expect, it } from 'vitest';
import {
  BASE_SWING,
  ESCALATION_STEP,
  FREE_BAND,
  MAX_ESCALATION,
  STARTING_ELO,
  applyRating,
  computeRatingDeltas,
  escalationFor,
} from './rating';

describe('rating — constants', () => {
  it('new players start at 800', () => {
    expect(STARTING_ELO).toBe(800);
  });

  it('base swing, free band and escalation match the agreed rules', () => {
    expect(BASE_SWING).toBe(7);
    expect(FREE_BAND).toBe(75);
    expect(ESCALATION_STEP).toBe(50);
    expect(MAX_ESCALATION).toBe(5);
  });
});

describe('rating — escalationFor', () => {
  it('is zero inside the free band', () => {
    expect(escalationFor(0)).toBe(0);
    expect(escalationFor(75)).toBe(0);
    expect(escalationFor(-75)).toBe(0);
  });

  it('does not escalate until a full extra 50 Elo', () => {
    expect(escalationFor(76)).toBe(0);
    expect(escalationFor(124)).toBe(0);
    expect(escalationFor(125)).toBe(1);
    expect(escalationFor(174)).toBe(1);
    expect(escalationFor(175)).toBe(2);
  });

  it('caps at five levels', () => {
    expect(escalationFor(275)).toBe(4);
    expect(escalationFor(325)).toBe(5);
    expect(escalationFor(1000)).toBe(5);
    expect(escalationFor(-1000)).toBe(5);
  });

  it('is symmetric for negative gaps', () => {
    expect(escalationFor(-125)).toBe(escalationFor(125));
    expect(escalationFor(-325)).toBe(escalationFor(325));
  });
});

describe('rating — computeRatingDeltas', () => {
  it('gives the base swing for equal ratings', () => {
    expect(computeRatingDeltas(800, 800)).toEqual({ winnerDelta: 7, loserDelta: -7 });
  });

  it('gives the base swing inside the free band', () => {
    expect(computeRatingDeltas(875, 800)).toEqual({ winnerDelta: 7, loserDelta: -7 });
    expect(computeRatingDeltas(800, 875)).toEqual({ winnerDelta: 7, loserDelta: -7 });
  });

  it('favourite wins: gains less, underdog loses less', () => {
    // Gap 175 → escalation 2 → swing 5.
    expect(computeRatingDeltas(975, 800)).toEqual({ winnerDelta: 5, loserDelta: -5 });
    // Gap 325 → escalation 5 (cap) → swing 2.
    expect(computeRatingDeltas(1125, 800)).toEqual({ winnerDelta: 2, loserDelta: -2 });
  });

  it('underdog wins: gains more, favourite loses more', () => {
    // Gap 175 → escalation 2 → swing 9.
    expect(computeRatingDeltas(800, 975)).toEqual({ winnerDelta: 9, loserDelta: -9 });
    // Gap 325 → escalation 5 (cap) → swing 12.
    expect(computeRatingDeltas(800, 1125)).toEqual({ winnerDelta: 12, loserDelta: -12 });
  });

  it('is zero-sum for every gap', () => {
    for (const gap of [0, 50, 75, 76, 100, 125, 175, 225, 275, 325, 500, 2000]) {
      const deltas = computeRatingDeltas(800 + gap, 800);
      expect(deltas.winnerDelta + deltas.loserDelta).toBe(0);
      const reverse = computeRatingDeltas(800, 800 + gap);
      expect(reverse.winnerDelta + reverse.loserDelta).toBe(0);
    }
  });

  it('never exceeds the ±12 cap', () => {
    for (const gap of [325, 400, 1000, 5000]) {
      expect(Math.abs(computeRatingDeltas(800 + gap, 800).winnerDelta)).toBeLessThanOrEqual(12);
      expect(Math.abs(computeRatingDeltas(800, 800 + gap).winnerDelta)).toBeLessThanOrEqual(12);
    }
  });
});

describe('rating — applyRating', () => {
  it('applies the deltas to both players', () => {
    expect(applyRating(800, 800)).toEqual({
      winnerDelta: 7,
      loserDelta: -7,
      winnerElo: 807,
      loserElo: 793,
    });
  });

  it('favourite win with a large gap stays near the old rating', () => {
    expect(applyRating(1125, 800)).toEqual({
      winnerDelta: 2,
      loserDelta: -2,
      winnerElo: 1127,
      loserElo: 798,
    });
  });

  it('underdog win moves the underdog up sharply', () => {
    expect(applyRating(800, 1125)).toEqual({
      winnerDelta: 12,
      loserDelta: -12,
      winnerElo: 812,
      loserElo: 1113,
    });
  });
});
