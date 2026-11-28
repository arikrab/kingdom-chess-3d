import { describe, expect, it } from 'vitest';
import { FACE_IDS } from '../types';
import type { Vec3 } from '../types';
import { FACE_ORIENTATIONS } from './faces';
import { SNAP_ROTATIONS, facePlacement } from './rotation';
import type { CubeRotation } from './rotation';

const Z_AXIS: Vec3 = { x: 0, y: 0, z: 1 };

/** rotateY then rotateX (matches CSS transform application right-to-left). */
function applyRotation(v: Vec3, rot: CubeRotation): Vec3 {
  const radY = (rot.rotateY * Math.PI) / 180;
  const radX = (rot.rotateX * Math.PI) / 180;

  const cosY = Math.cos(radY);
  const sinY = Math.sin(radY);
  const x = v.x * cosY + v.z * sinY;
  const z = -v.x * sinY + v.z * cosY;
  const y = v.y;

  const cosX = Math.cos(radX);
  const sinX = Math.sin(radX);
  const ny = y * cosX - z * sinX;
  const nz = y * sinX + z * cosX;

  return { x, y: ny, z: nz };
}

function close(a: Vec3, b: Vec3): boolean {
  return (
    Math.abs(a.x - b.x) < 1e-9 &&
    Math.abs(a.y - b.y) < 1e-9 &&
    Math.abs(a.z - b.z) < 1e-9
  );
}

describe('cube rotation', () => {
  it.each([...FACE_IDS])('%s placement maps +z to its normal', (face) => {
    const placed = applyRotation(Z_AXIS, facePlacement(face));
    expect(close(placed, FACE_ORIENTATIONS[face].normal)).toBe(true);
  });

  it.each([...FACE_IDS])('%s snap maps its normal to +z', (face) => {
    const snapped = applyRotation(FACE_ORIENTATIONS[face].normal, SNAP_ROTATIONS[face]);
    expect(close(snapped, Z_AXIS)).toBe(true);
  });
});
