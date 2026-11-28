import { facePlacement } from '../../engine';
import type { CubeRotation, FaceId } from '../../engine';

/** A view rotation: orbit (X/Y) plus an in-plane roll (Z). */
export interface ViewRotation {
  rotateX: number;
  rotateY: number;
  rotateZ: number;
}

/**
 * Engine rotations use a math convention: +x right, +y up, +z front (right-handed).
 * CSS 3D uses +x right, +y down, +z front. A y-flip converts the engine world to
 * the CSS world; it conjugates X- and Z-rotations (negate their angles) and
 * leaves Y-rotations unchanged (they act in the x–z plane). This keeps the
 * rendered cube's face adjacency consistent with the engine topology.
 */
export function engineRotationToCss(rotation: CubeRotation): string {
  return `rotateX(${-rotation.rotateX}deg) rotateY(${rotation.rotateY}deg)`;
}

/**
 * Full view transform. The Z roll is outermost so it spins the whole view (and
 * therefore any face-snapped board) in the screen plane.
 */
export function viewRotationToCss(rotation: ViewRotation): string {
  return `rotateZ(${-rotation.rotateZ}deg) ${engineRotationToCss(rotation)}`;
}

/**
 * CSS transform that places a face on the cube. Derived from the engine's
 * `facePlacement` (inverse of the snap rotation) so the UI and engine geometry
 * can never drift apart.
 */
export function buildFaceTransform(faceId: FaceId): string {
  const placement = facePlacement(faceId);
  return `${engineRotationToCss(placement)} translateZ(calc(var(--face-size) / 2))`;
}
