import type { FaceId } from '../../engine';
import { createBoardGrid } from '../board/BoardGrid';

const EDGES = ['top', 'bottom', 'left', 'right'] as const;

/** Tile-coordinate prefix per face (North is standard a1..h8). */
const FACE_PREFIX = {
  north: '',
  south: 's',
  east: 'e',
  west: 'w',
  top: 't',
  bottom: 'b',
} as const satisfies Record<FaceId, string>;

/** A single cube face: an 8×8 board, a label, and tappable edge indicators. */
export function createFaceBoard(faceId: FaceId): HTMLElement {
  const face = document.createElement('div');
  face.className = 'face';
  face.dataset.face = faceId;

  face.appendChild(createBoardGrid(FACE_PREFIX[faceId]));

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
