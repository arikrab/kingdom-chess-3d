import { describe, expect, it } from 'vitest';
import { FACE_IDS } from '../types';
import { DEFAULT_CONFIG, canCrossFaces } from './config';

describe('DEFAULT_CONFIG', () => {
  it('partitions the six faces into crossable + isolated', () => {
    const all = new Set<string>([...DEFAULT_CONFIG.interKingdomFaces, ...DEFAULT_CONFIG.isolatedFaces]);
    expect(all.size).toBe(6);
    expect([...all].sort()).toEqual([...FACE_IDS].sort());
  });

  it('never marks a face as both crossable and isolated', () => {
    for (const face of DEFAULT_CONFIG.isolatedFaces) {
      expect(DEFAULT_CONFIG.interKingdomFaces).not.toContain(face);
    }
  });

  it('allows N/S/E/W to cross and keeps Top/Bottom isolated', () => {
    expect(canCrossFaces('north')).toBe(true);
    expect(canCrossFaces('south')).toBe(true);
    expect(canCrossFaces('east')).toBe(true);
    expect(canCrossFaces('west')).toBe(true);
    expect(canCrossFaces('top')).toBe(false);
    expect(canCrossFaces('bottom')).toBe(false);
  });
});
