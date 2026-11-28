import type { FaceId, FaceOrientation } from '../types';
import { vec3 } from './vec';

/**
 * Canonical face orientations for a unit cube centered at the origin.
 *
 * Invariant (tested): `right × up === normal` for every face (right-handed).
 * This table is the single source of truth for BOTH the engine transition table
 * and the UI's CSS face placement/rotation.
 */
export const FACE_ORIENTATIONS = {
  north: { id: 'north', normal: vec3(0, 0, 1), up: vec3(0, 1, 0), right: vec3(1, 0, 0) },
  south: { id: 'south', normal: vec3(0, 0, -1), up: vec3(0, 1, 0), right: vec3(-1, 0, 0) },
  east: { id: 'east', normal: vec3(1, 0, 0), up: vec3(0, 1, 0), right: vec3(0, 0, -1) },
  west: { id: 'west', normal: vec3(-1, 0, 0), up: vec3(0, 1, 0), right: vec3(0, 0, 1) },
  top: { id: 'top', normal: vec3(0, 1, 0), up: vec3(0, 0, -1), right: vec3(1, 0, 0) },
  bottom: { id: 'bottom', normal: vec3(0, -1, 0), up: vec3(0, 0, 1), right: vec3(1, 0, 0) },
} as const satisfies Record<FaceId, FaceOrientation>;
