import { FACE_IDS } from '../engine';
import type { FaceId } from '../engine';
import { createCubeControls } from './cube/CubeControls';
import { createCubeScene } from './cube/CubeScene';
import './cube/cube.css';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app root element');
}

const scene = createCubeScene();
app.appendChild(scene.scene);

const controls = createCubeControls({ cube: scene.cube, scene: scene.scene });
app.appendChild(controls.hud);

function isFaceId(value: string | null): value is FaceId {
  return value !== null && (FACE_IDS as readonly string[]).includes(value);
}

// QA helper: `?face=east` snaps the cube to a face on load.
const faceParam = new URLSearchParams(window.location.search).get('face');
if (isFaceId(faceParam)) {
  controls.snapTo(faceParam);
}
