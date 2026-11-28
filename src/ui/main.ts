import { DEFAULT_CONFIG, FACE_IDS } from '../engine';
import type { FaceId } from '../engine';
import { createCubeControls } from './cube/CubeControls';
import { createCubeScene } from './cube/CubeScene';
import { createDemoGame } from './game/demo';
import { createGameController } from './game/GameController';
import './cube/cube.css';
import './game/game.css';

const app = document.getElementById('app');
if (!app) {
  throw new Error('Missing #app root element');
}

const scene = createCubeScene();
app.appendChild(scene.scene);

const game = createGameController({
  cube: scene.cube,
  // Lock rule off for the demo so cross-board moves are immediately visible.
  config: { ...DEFAULT_CONFIG, lockRuleEnabled: false },
  state: createDemoGame(),
});
app.appendChild(game.element);

const controls = createCubeControls({
  cube: scene.cube,
  scene: scene.scene,
  onSquareTap: (square) => game.onTap(square),
});
app.appendChild(controls.hud);

function isFaceId(value: string | null): value is FaceId {
  return value !== null && (FACE_IDS as readonly string[]).includes(value);
}

// QA helper: `?face=east` snaps the cube to a face on load.
const faceParam = new URLSearchParams(window.location.search).get('face');
if (isFaceId(faceParam)) {
  controls.snapTo(faceParam);
}
