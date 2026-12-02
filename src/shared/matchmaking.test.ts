import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MATCHMAKING,
  bandFor,
  findMatch,
  type QueueEntry,
} from './matchmaking';

const entry = (userId: string, elo: number, joinedAt: number): QueueEntry => ({
  userId,
  elo,
  joinedAt,
});

describe('matchmaking — band widening', () => {
  it('starts at ±75', () => {
    expect(bandFor(0)).toBe(75);
    expect(bandFor(7_999)).toBe(75);
  });

  it('widens by 50 every 8 seconds', () => {
    expect(bandFor(8_000)).toBe(125);
    expect(bandFor(16_000)).toBe(175);
    expect(bandFor(24_000)).toBe(225);
  });

  it('caps at ±400', () => {
    expect(bandFor(60_000)).toBe(400);
    expect(bandFor(10_000_000)).toBe(400);
  });

  it('uses the default configuration', () => {
    expect(DEFAULT_MATCHMAKING).toEqual({
      initialBand: 75,
      bandStep: 50,
      widenEveryMs: 8_000,
      maxBand: 400,
    });
  });
});

describe('matchmaking — findMatch', () => {
  const T0 = 1_000_000;

  it('matches players inside each other’s band immediately', () => {
    const match = findMatch([entry('a', 800, T0), entry('b', 850, T0)], T0);
    expect(match?.first.userId).toBe('a');
    expect(match?.second.userId).toBe('b');
  });

  it('does not match a gap wider than both bands', () => {
    const match = findMatch([entry('a', 800, T0), entry('b', 1_000, T0)], T0);
    expect(match).toBeNull();
  });

  it('matches a wide gap once both players have waited long enough', () => {
    // 200 Elo gap needs a band of >= 200 → 75 + 3×50 = 225 → 24 s.
    const bothWaited = T0 + 24_000;
    const match = findMatch([entry('a', 800, T0), entry('b', 1_000, T0)], bothWaited);
    expect(match?.first.userId).toBe('a');
    expect(match?.second.userId).toBe('b');
  });

  it('does not match when only one player’s window is wide enough', () => {
    const now = T0 + 30_000;
    // "a" waited 30 s (band 200), "b" joined just now (band 75); gap 200 > 75.
    const match = findMatch([entry('a', 800, T0), entry('b', 1_000, T0 + 30_000)], now);
    expect(match).toBeNull();
  });

  it('prefers the closest-rated opponent', () => {
    const match = findMatch(
      [entry('a', 800, T0), entry('b', 1_200, T0), entry('c', 820, T0)],
      T0 + 80_000, // all bands wide enough
    );
    expect(match?.first.userId).toBe('a');
    expect(match?.second.userId).toBe('c');
  });

  it('matches the longest-waiting player first', () => {
    const match = findMatch(
      [
        entry('new1', 800, T0 + 10_000),
        entry('old', 810, T0),
        entry('new2', 805, T0 + 20_000),
      ],
      T0 + 30_000,
    );
    expect(match?.first.userId).toBe('old');
  });

  it('returns null for empty or single-player queues', () => {
    expect(findMatch([], T0)).toBeNull();
    expect(findMatch([entry('solo', 800, T0)], T0)).toBeNull();
  });
});
