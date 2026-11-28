/**
 * Kingdoms engine — public API.
 *
 * Pure TypeScript: no DOM, no CSS, no browser globals. This module tree is
 * enforced DOM-free by `tsconfig.engine.json` and by running engine tests in a
 * `node` environment.
 */
export const ENGINE_VERSION = '0.1.0' as const;

export type {
  AnyDirection,
  DiagonalDirection,
  Direction,
  Edge,
  EdgeTransition,
  FaceId,
  FaceOrientation,
  Square,
  StepResult,
  Vec3,
} from './types';
export { FACE_IDS } from './types';
export { isFaceId } from './types';
export { FACE_ORIENTATIONS } from './cube/faces';
export {
  CARDINAL_TRANSITIONS,
  DIRECTIONS,
  getAdjacentFaces,
  oppositeDirection,
  oppositeFace,
  stepCardinal,
} from './cube/transitions';
export type { CubeRotation } from './cube/rotation';
export { SNAP_ROTATIONS, facePlacement } from './cube/rotation';

// Gameplay foundation (rules still being adjusted — see docs/rules.md).
export * from './game';
export * from './ai/bot';
