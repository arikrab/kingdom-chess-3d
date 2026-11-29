import { describe, expect, it } from 'vitest';
import { FACE_IDS } from '../types';
import {
  DEFAULT_CONFIG,
  KNIGHT_EDGE_UNLOCK_BOARD_MOVES,
  KNIGHT_EDGE_UNLOCK_TOTAL_PLIES,
  canCrossFaces,
} from './config';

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

  it('uses the exported unlock constants as the knight edge defaults', () => {
    expect(DEFAULT_CONFIG.knightEdgeUnlockBoardMoves).toBe(KNIGHT_EDGE_UNLOCK_BOARD_MOVES);
    expect(DEFAULT_CONFIG.knightEdgeUnlockTotalPlies).toBe(KNIGHT_EDGE_UNLOCK_TOTAL_PLIES);
    // Locked to the canonical 14 board moves / 80 total plies.
    expect(DEFAULT_CONFIG.knightEdgeUnlockBoardMoves).toBe(14);
    expect(DEFAULT_CONFIG.knightEdgeUnlockTotalPlies).toBe(80);
  });

  it('keeps same-side entry and the backward-capture lock enabled by default', () => {
    expect(DEFAULT_CONFIG.sameSideEntryUntilUnlock).toBe(true);
    expect(DEFAULT_CONFIG.backwardCaptureLock).toBe(true);
  });
});
