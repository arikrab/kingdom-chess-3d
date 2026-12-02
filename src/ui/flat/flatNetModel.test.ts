import { describe, expect, it } from 'vitest';
import {
  BELT_ORDER,
  ZOOM_MAX,
  ZOOM_MIN,
  anchorScroll,
  beltOrder,
  beltRotation,
  clampZoom,
  loopWrap,
  lowerAttachment,
  upperAttachment,
  zoomByPinch,
} from './flatNetModel';

describe('flatNetModel — belt order & orientation', () => {
  it('white belt runs North → East → South → West', () => {
    expect([...beltOrder(false)]).toEqual(['north', 'east', 'south', 'west']);
    expect([...BELT_ORDER]).toEqual(['north', 'east', 'south', 'west']);
  });

  it('black belt is reversed so the cube reads upside down', () => {
    expect([...beltOrder(true)]).toEqual(['west', 'south', 'east', 'north']);
  });

  it('belt boards are unrotated for White and 180° for Black', () => {
    expect(beltRotation(false)).toBe(0);
    expect(beltRotation(true)).toBe(180);
  });

  it('upper/lower attachments swap faces and gain 180° when flipped', () => {
    expect(upperAttachment(false, 'north')).toEqual({ face: 'top', rotation: 0 });
    expect(lowerAttachment(false, 'north')).toEqual({ face: 'bottom', rotation: 0 });
    expect(upperAttachment(true, 'north')).toEqual({ face: 'bottom', rotation: 180 });
    expect(lowerAttachment(true, 'north')).toEqual({ face: 'top', rotation: 180 });
  });

  it('attachment rotations match the engine cardinal transitions', () => {
    // Top above: north 0, east 90, south 180, west -90.
    expect(upperAttachment(false, 'east')).toEqual({ face: 'top', rotation: 90 });
    expect(upperAttachment(false, 'south')).toEqual({ face: 'top', rotation: 180 });
    expect(upperAttachment(false, 'west')).toEqual({ face: 'top', rotation: -90 });
    // Bottom below: north 0, east -90, south 180, west 90.
    expect(lowerAttachment(false, 'east')).toEqual({ face: 'bottom', rotation: -90 });
    expect(lowerAttachment(false, 'south')).toEqual({ face: 'bottom', rotation: 180 });
    expect(lowerAttachment(false, 'west')).toEqual({ face: 'bottom', rotation: 90 });
  });
});

describe('flatNetModel — zoom & wrap', () => {
  it('clamps zoom to [ZOOM_MIN, ZOOM_MAX]', () => {
    expect(clampZoom(0)).toBe(ZOOM_MIN);
    expect(clampZoom(5)).toBe(ZOOM_MAX);
    expect(clampZoom(1)).toBe(1);
  });

  it('pinch zoom is damped and capped', () => {
    expect(zoomByPinch(1, 1)).toBeCloseTo(1);
    expect(zoomByPinch(1, 4)).toBe(ZOOM_MAX); // 4^0.5 = 2 → clamped
    expect(zoomByPinch(1, 0.09)).toBe(ZOOM_MIN); // 0.3 → clamped
    expect(zoomByPinch(1, 1.21)).toBeCloseTo(1.1); // 1.1^2 = 1.21
  });

  it('loopWrap leaves the middle window unchanged', () => {
    const cycle = 2080;
    expect(loopWrap(2080, cycle, 1)).toBe(2080);
    expect(loopWrap(3000, cycle, 1)).toBe(3000); // < 2*cycle
  });

  it('loopWrap wraps over/under the window at zoom 1', () => {
    const cycle = 2080;
    expect(loopWrap(cycle * 2 + 100, cycle, 1)).toBe(cycle + 100); // 4260 → 2180
    expect(loopWrap(cycle * 0.5 - 100, cycle, 1)).toBe(cycle * 1.5 - 100); // 940 → 3020
  });

  it('loopWrap respects the pinch zoom scale', () => {
    const cycle = 2080;
    const zoom = 1.4;
    const scaled = cycle * zoom;
    expect(loopWrap(scaled * 2 + 50, cycle, zoom)).toBe(scaled + 50);
  });

  it('loopWrap guards a zero/NaN cycle', () => {
    expect(loopWrap(500, 0, 1)).toBe(500);
    expect(Number.isFinite(loopWrap(500, 2080, 1))).toBe(true);
  });

  it('anchorScroll keeps the focal content coordinate fixed', () => {
    // Zooming 1→2 around viewport midpoint 50: (scroll + mid)*2 - mid.
    expect(anchorScroll(1000, 50, 2)).toBe((1000 + 50) * 2 - 50);
  });
});
