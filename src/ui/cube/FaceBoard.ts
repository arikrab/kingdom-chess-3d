import type { FaceId } from '../../engine';
import { createBoardGrid } from '../board/BoardGrid';

/** A single cube face: an 8×8 board with a face-label badge. */
export function createFaceBoard(faceId: FaceId): HTMLElement {
  const face = document.createElement('div');
  face.className = 'face';
  face.dataset.face = faceId;

  face.appendChild(createBoardGrid());

  const label = document.createElement('div');
  label.className = 'face-label';
  label.textContent = faceId.toUpperCase();
  face.appendChild(label);

  return face;
}
