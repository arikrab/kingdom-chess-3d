import type { FaceId, Square } from '../types';

/**
 * The four side kingdoms form a ring. Unfolded they are a cylinder:
 * 8 rows (top/bottom rims are walls) × 32 columns (4 boards, wrapping).
 *
 * Order around the ring: north -> east -> south -> west -> north.
 * All belt edge transitions preserve the row, so a single shared row axis works.
 */
export const BELT_FACES = ['north', 'east', 'south', 'west'] as const;
export type BeltFace = (typeof BELT_FACES)[number];
export const BELT_WIDTH = BELT_FACES.length * 8; // 32 columns
export const BELT_ROWS = 8;

export interface BeltSquare {
  readonly row: number;
  readonly col: number;
}

export function isBeltFace(face: FaceId): face is BeltFace {
  return (BELT_FACES as readonly string[]).includes(face);
}

export function wrapCol(col: number): number {
  return ((col % BELT_WIDTH) + BELT_WIDTH) % BELT_WIDTH;
}

export function toBelt(square: Square): BeltSquare | null {
  if (!isBeltFace(square.face)) return null;
  const index = BELT_FACES.indexOf(square.face);
  return { row: square.row, col: index * 8 + square.col };
}

export function fromBelt(belt: BeltSquare): Square {
  const col = wrapCol(belt.col);
  const index = Math.floor(col / 8);
  const face = BELT_FACES[index];
  if (face === undefined) {
    throw new Error(`Invalid belt position: ${belt.col}`);
  }
  return { face, row: belt.row, col: col % 8 };
}
