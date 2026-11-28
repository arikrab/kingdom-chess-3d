import { facePlacement } from '../../engine';
import type { CubeRotation, FaceId } from '../../engine';

/**
 * Engine rotations use a math convention: +x right, +y up, +z front (right-handed).
 * CSS 3D uses +x right, +y down, +z front. A y-flip converts the engine world to
 * the CSS world; it conjugates X-rotations (rx_css = -rx_engine) and leaves
 * Y-rotations unchanged (they act in the x–z plane). This keeps the rendered
 * cube's face adjacency consistent with the engine topology (top stays on top).
 */
export function engineRotationToCss(rotation: CubeRotation): string {
  return `rotateX(${-rotation.rotateX}deg) rotateY(${rotation.rotateY}deg)`;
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
