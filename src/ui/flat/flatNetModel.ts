/**
 * Pure, DOM-free layout math for the 2D "flat net" view.
 *
 * Kept separate from flatNet.ts so the geometry, orientation and zoom/wrap
 * rules can be unit-tested in the node Vitest environment without a browser.
 */

export type BeltFace = 'north' | 'east' | 'south' | 'west';
export type PoleFace = 'top' | 'bottom';

/** The belt in cube order (North's right edge meets East, … West's right meets North). */
export const BELT_ORDER: readonly BeltFace[] = ['north', 'east', 'south', 'west'];

export const ZOOM_MIN = 0.4;
export const ZOOM_MAX = 1.45;

/** Number of repeated belt cycles in the slider (must be ≥ 2 for looping). */
export const CYCLES = 3;

/**
 * Rotation of the Top kingdom when drawn ABOVE a belt kingdom, derived from the
 * engine's cardinal transitions (which edge of Top touches this belt face's top
 * edge): north 0°, east 90°, south 180°, west -90°.
 */
export const TOP_ABOVE: Record<BeltFace, number> = { north: 0, east: 90, west: -90, south: 180 };

/**
 * Rotation of the Bottom kingdom when drawn BELOW a belt kingdom: north 0°,
 * east -90°, south 180°, west 90°.
 */
export const BOTTOM_BELOW: Record<BeltFace, number> = { north: 0, east: -90, west: 90, south: 180 };

export interface Attachment {
  readonly face: PoleFace;
  readonly rotation: number;
}

/** Belt column order: reversed for Black (the cube appears upside down). */
export function beltOrder(flipped: boolean): readonly BeltFace[] {
  return flipped ? [...BELT_ORDER].reverse() : [...BELT_ORDER];
}

/** A belt board is rotated 180° for Black so their pieces sit at the bottom. */
export function beltRotation(flipped: boolean): number {
  return flipped ? 180 : 0;
}

/** The kingdom copy shown ABOVE a belt kingdom (and its rotation). */
export function upperAttachment(flipped: boolean, belt: BeltFace): Attachment {
  return flipped
    ? { face: 'bottom', rotation: (BOTTOM_BELOW[belt] + 180) % 360 }
    : { face: 'top', rotation: TOP_ABOVE[belt] };
}

/** The kingdom copy shown BELOW a belt kingdom (and its rotation). */
export function lowerAttachment(flipped: boolean, belt: BeltFace): Attachment {
  return flipped
    ? { face: 'top', rotation: (TOP_ABOVE[belt] + 180) % 360 }
    : { face: 'bottom', rotation: BOTTOM_BELOW[belt] };
}

export function clampZoom(value: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
}

/** Damped pinch curve: two fingers spreading 2× zoom by ~√2, capped. */
export function zoomByPinch(startZoom: number, ratio: number): number {
  return clampZoom(startZoom * Math.pow(Math.max(0, ratio), 0.5));
}

/**
 * Keep the loop slider seamless: map any scroll offset back into the middle
 * cycle's window `[0.5·cycle, 2·cycle]` (scaled by the pinch zoom). A bounded
 * whole-cycle step avoids an infinite loop on float edges.
 */
export function loopWrap(scrollLeft: number, cycleWidth: number, zoom: number): number {
  if (cycleWidth <= 0) return scrollLeft;
  const cycle = Math.max(1, cycleWidth * zoom);
  let value = scrollLeft;
  for (let i = 0; i < 8 && value > cycle * 2; i += 1) value -= cycle;
  for (let i = 0; i < 8 && value < cycle * 0.5; i += 1) value += cycle;
  return value;
}

/**
 * Recompute a scroll position so the content point at `mid` (viewport px) stays
 * under the same content coordinate after zooming by `factor` (new/old zoom).
 */
export function anchorScroll(scroll: number, mid: number, factor: number): number {
  return (scroll + mid) * factor - mid;
}
