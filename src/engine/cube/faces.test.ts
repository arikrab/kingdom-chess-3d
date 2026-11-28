import { describe, expect, it } from 'vitest';
import { FACE_IDS } from '../types';
import type { Vec3 } from '../types';
import { FACE_ORIENTATIONS } from './faces';
import { cross, dot } from './vec';

/** Normalize signed zero (-0 → +0) so geometric equality is exact. */
function norm(v: Vec3): Vec3 {
  return { x: v.x + 0, y: v.y + 0, z: v.z + 0 };
}

describe('FACE_ORIENTATIONS', () => {
  it('defines all six faces', () => {
    expect(Object.keys(FACE_ORIENTATIONS).sort()).toEqual([...FACE_IDS].sort());
  });

  it.each([...FACE_IDS])('%s is right-handed: right × up === normal', (face) => {
    const o = FACE_ORIENTATIONS[face];
    expect(norm(cross(o.right, o.up))).toEqual(norm(o.normal));
  });

  it.each([...FACE_IDS])('%s basis is orthonormal', (face) => {
    const o = FACE_ORIENTATIONS[face];
    expect(Math.abs(dot(o.up, o.right))).toBe(0);
    expect(Math.abs(dot(o.normal, o.up))).toBe(0);
    expect(Math.abs(dot(o.normal, o.right))).toBe(0);
    expect(dot(o.normal, o.normal)).toBe(1);
    expect(dot(o.up, o.up)).toBe(1);
    expect(dot(o.right, o.right)).toBe(1);
  });
});
