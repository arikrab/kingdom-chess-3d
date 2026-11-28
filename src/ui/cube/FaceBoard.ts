import type { FaceId } from '../../engine';
import { createBoardGrid } from '../board/BoardGrid';

const EDGES = ['top', 'bottom', 'left', 'right'] as const;

/** A single cube face: an 8×8 board, a label, and tappable edge indicators. */
export function createFaceBoard(faceId: FaceId): HTMLElement {
  const face = document.createElement('div');
  face.className = 'face';
  face.dataset.face = faceId;

  face.appendChild(createBoardGrid());

  const label = document.createElement('div');
  label.className = 'face-label';
  label.textContent = faceId.toUpperCase();
  face.appendChild(label);

  for (const edge of EDGES) {
    const indicator = document.createElement('div');
    indicator.className = `edge-indicator edge-${edge}`;
    indicator.dataset.edge = edge;
    indicator.setAttribute('aria-hidden', 'true');
    face.appendChild(indicator);
  }

  return face;
}
