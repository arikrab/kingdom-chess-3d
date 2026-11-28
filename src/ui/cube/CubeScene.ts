import { FACE_IDS } from '../../engine';
import { createFaceBoard } from './FaceBoard';
import { buildFaceTransform } from './faceTransform';

export interface CubeScene {
  /** The perspective stage. */
  readonly scene: HTMLElement;
  /** The rotatable `preserve-3d` cube element. */
  readonly cube: HTMLElement;
}

/** Builds the perspective stage and the 6-face CSS 3D cube. */
export function createCubeScene(): CubeScene {
  const scene = document.createElement('div');
  scene.className = 'scene';

  const cube = document.createElement('div');
  cube.className = 'cube';

  for (const faceId of FACE_IDS) {
    const face = createFaceBoard(faceId);
    face.style.transform = buildFaceTransform(faceId);
    cube.appendChild(face);
  }

  scene.appendChild(cube);
  return { scene, cube };
}
