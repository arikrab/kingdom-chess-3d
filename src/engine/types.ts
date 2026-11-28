/**
 * Cube-level primitives. Pure data — no DOM, no CSS, no browser globals.
 */

export const FACE_IDS = ['north', 'south', 'east', 'west', 'top', 'bottom'] as const;
export type FaceId = (typeof FACE_IDS)[number];

/** Type guard for a face id string. */
export function isFaceId(value: string | undefined): value is FaceId {
  return value !== undefined && (FACE_IDS as readonly string[]).includes(value);
}

/** Cardinal (face-local) movement directions. */
export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

/** Diagonal directions (reserved for the gameplay/move phase). */
export type DiagonalDirection = 'UP_LEFT' | 'UP_RIGHT' | 'DOWN_LEFT' | 'DOWN_RIGHT';
export type AnyDirection = Direction | DiagonalDirection;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** A board square: a cell on one face. row/col are 0..7. */
export interface Square {
  face: FaceId;
  row: number;
  col: number;
}

/** Canonical orientation of one cube face (single source of truth). */
export interface FaceOrientation {
  id: FaceId;
  /** Outward normal (world unit vector). */
  normal: Vec3;
  /** World direction of the face's local "up" (toward row 0). */
  up: Vec3;
  /** World direction of the face's local "right" (toward col 7). */
  right: Vec3;
}

export type Edge = 'top' | 'bottom' | 'left' | 'right';

/**
 * One directed edge transition: moving in `fromDirection` off `fromFace` enters
 * `toFace` at `toEdge`. `reversed` means cell order along the edge flips
 * (7 − i); `rotatedDirection` is the piece's new local direction after crossing.
 */
export interface EdgeTransition {
  fromFace: FaceId;
  fromDirection: Direction;
  toFace: FaceId;
  toEdge: Edge;
  reversed: boolean;
  rotatedDirection: Direction;
}

/** Result of one cardinal step: a square plus the (possibly rotated) direction. */
export interface StepResult {
  square: Square;
  direction: Direction;
}
