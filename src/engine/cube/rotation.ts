import type { FaceId } from '../types';

export interface CubeRotation {
  /** Degrees around the X axis. */
  rotateX: number;
  /** Degrees around the Y axis. */
  rotateY: number;
}

/**
 * Container rotation (degrees) that brings each face flat-on to the viewer.
 * Single source of truth for the UI's snap/focus controls.
 */
export const SNAP_ROTATIONS = {
  north: { rotateX: 0, rotateY: 0 },
  south: { rotateX: 0, rotateY: 180 },
  east: { rotateX: 0, rotateY: -90 },
  west: { rotateX: 0, rotateY: 90 },
  top: { rotateX: 90, rotateY: 0 },
  bottom: { rotateX: -90, rotateY: 0 },
} as const satisfies Record<FaceId, CubeRotation>;

/**
 * Face placement rotation: the transform that positions a face on the cube.
 * It is the inverse of the snap rotation (negate both single-axis angles), so
 * the UI derives CSS placement from the same source of truth.
 */
export function facePlacement(face: FaceId): CubeRotation {
  const s = SNAP_ROTATIONS[face];
  return { rotateX: -s.rotateX, rotateY: -s.rotateY };
}
