import { FACE_IDS, FACE_ORIENTATIONS, SNAP_ROTATIONS } from '../../engine';
import type { CubeRotation, FaceId, Vec3 } from '../../engine';
import { engineRotationToCss } from './faceTransform';

const DEG = Math.PI / 180;
const HOME_VIEW: CubeRotation = { rotateX: 22, rotateY: -36 };
const MIN_ZOOM = 0.55;
const MAX_ZOOM = 1.8;
const DRAG_SENSITIVITY = 0.35;
const KEY_STEP = 15;

const FACE_LABELS = {
  north: 'North',
  south: 'South',
  east: 'East',
  west: 'West',
  top: 'Top',
  bottom: 'Bottom',
} as const satisfies Record<FaceId, string>;

const KEY_TO_FACE: Record<string, FaceId> = Object.fromEntries(
  FACE_IDS.map((face, index) => [String(index + 1), face] as const),
);

export interface CubeControlsOptions {
  cube: HTMLElement;
  scene: HTMLElement;
  initialRotation?: CubeRotation;
}

export interface CubeControls {
  readonly hud: HTMLElement;
  setRotation(rotation: CubeRotation, animate: boolean): void;
  snapTo(face: FaceId): void;
  getRotation(): CubeRotation;
  dispose(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function rotateVec(v: Vec3, rotation: CubeRotation): Vec3 {
  const ry = rotation.rotateY * DEG;
  const rx = rotation.rotateX * DEG;
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const x1 = v.x * cosY + v.z * sinY;
  const z1 = -v.x * sinY + v.z * cosY;
  const y1 = v.y;
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  return { x: x1, y: y1 * cosX - z1 * sinX, z: y1 * sinX + z1 * cosX };
}

function frontFaceId(rotation: CubeRotation): FaceId {
  let best: FaceId = 'north';
  let bestZ = -Infinity;
  for (const face of FACE_IDS) {
    const z = rotateVec(FACE_ORIENTATIONS[face].normal, rotation).z;
    if (z > bestZ) {
      bestZ = z;
      best = face;
    }
  }
  return best;
}

/**
 * Drag-to-rotate, wheel zoom, snap/focus controls and the on-screen HUD.
 * The cube rotation state lives here; transforms are applied to the cube element.
 */
export function createCubeControls(options: CubeControlsOptions): CubeControls {
  const { cube, scene } = options;
  let rotation: CubeRotation = options.initialRotation ?? { ...HOME_VIEW };
  let zoom = 1;
  let autoRotate = false;
  let rafId: number | null = null;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let activeFace: FaceId | null = null;

  // ---- HUD ----
  const hud = document.createElement('div');
  hud.className = 'hud';

  const brand = document.createElement('div');
  brand.className = 'brand';
  brand.textContent = 'KINGDOMS';

  const status = document.createElement('div');
  status.className = 'status';

  const controls = document.createElement('div');
  controls.className = 'controls';

  const faceRow = document.createElement('div');
  faceRow.className = 'btn-row';
  const faceButtons = new Map<FaceId, HTMLButtonElement>();
  for (const face of FACE_IDS) {
    const btn = makeButton(FACE_LABELS[face]);
    btn.addEventListener('click', () => snapTo(face));
    faceButtons.set(face, btn);
    faceRow.appendChild(btn);
  }
  const homeButton = makeButton('3D view');
  homeButton.addEventListener('click', showHome);
  faceRow.appendChild(homeButton);

  const toggleRow = document.createElement('div');
  toggleRow.className = 'btn-row';
  const autoButton = makeButton('Auto-rotate');
  autoButton.addEventListener('click', () => setAutoRotate(!autoRotate));
  toggleRow.appendChild(autoButton);

  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = 'Drag to rotate · scroll to zoom · keys 1–6 snap to a face';

  controls.append(faceRow, toggleRow, hint);
  hud.append(brand, status, controls);

  // ---- transform ----
  function applyTransform(animate: boolean): void {
    cube.style.transition = animate
      ? 'transform 0.55s cubic-bezier(0.22, 0.85, 0.2, 1)'
      : 'none';
    cube.style.transform = `scale(${zoom}) ${engineRotationToCss(rotation)}`;
    updateStatus();
  }

  function setRotation(next: CubeRotation, animate: boolean): void {
    rotation = { rotateX: clamp(next.rotateX, -90, 90), rotateY: next.rotateY };
    applyTransform(animate);
  }

  function snapTo(face: FaceId): void {
    setAutoRotate(false);
    activeFace = face;
    const snap = SNAP_ROTATIONS[face];
    setRotation({ rotateX: snap.rotateX, rotateY: snap.rotateY }, true);
  }

  function showHome(): void {
    setAutoRotate(false);
    activeFace = null;
    setRotation({ ...HOME_VIEW }, true);
  }

  function setAutoRotate(enabled: boolean): void {
    autoRotate = enabled;
    if (enabled) {
      if (rafId === null) {
        const tick = (): void => {
          rotation = { rotateX: rotation.rotateX, rotateY: rotation.rotateY + 0.35 };
          applyTransform(false);
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      }
    } else if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    updateStatus();
  }

  function updateStatus(): void {
    const front = frontFaceId(rotation);
    status.textContent = `Front: ${FACE_LABELS[front]}`;
    for (const [face, btn] of faceButtons) {
      btn.classList.toggle('is-active', activeFace === face);
    }
    homeButton.classList.toggle('is-active', activeFace === null);
    autoButton.classList.toggle('is-active', autoRotate);
  }

  // ---- pointer drag ----
  function onPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    activeFace = null;
    setAutoRotate(false);
    scene.setPointerCapture(event.pointerId);
    applyTransform(false);
    event.preventDefault();
  }

  function onPointerMove(event: PointerEvent): void {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    setRotation(
      {
        rotateX: rotation.rotateX - dy * DRAG_SENSITIVITY,
        rotateY: rotation.rotateY + dx * DRAG_SENSITIVITY,
      },
      false,
    );
  }

  function onPointerUp(event: PointerEvent): void {
    if (!dragging) return;
    dragging = false;
    if (scene.hasPointerCapture(event.pointerId)) {
      scene.releasePointerCapture(event.pointerId);
    }
    applyTransform(false);
  }

  function onWheel(event: WheelEvent): void {
    event.preventDefault();
    zoom = clamp(zoom * (1 - event.deltaY * 0.0015), MIN_ZOOM, MAX_ZOOM);
    applyTransform(false);
  }

  function onKeyDown(event: KeyboardEvent): void {
    const face = KEY_TO_FACE[event.key];
    if (face) {
      snapTo(face);
      event.preventDefault();
      return;
    }
    switch (event.key) {
      case '0':
      case 'Escape':
        showHome();
        break;
      case 'ArrowLeft':
        setRotation({ rotateX: rotation.rotateX, rotateY: rotation.rotateY - KEY_STEP }, true);
        break;
      case 'ArrowRight':
        setRotation({ rotateX: rotation.rotateX, rotateY: rotation.rotateY + KEY_STEP }, true);
        break;
      case 'ArrowUp':
        setRotation({ rotateX: rotation.rotateX + KEY_STEP, rotateY: rotation.rotateY }, true);
        break;
      case 'ArrowDown':
        setRotation({ rotateX: rotation.rotateX - KEY_STEP, rotateY: rotation.rotateY }, true);
        break;
      default:
        break;
    }
  }

  scene.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  scene.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);

  applyTransform(false);

  return {
    hud,
    setRotation,
    snapTo,
    getRotation: () => ({ ...rotation }),
    dispose: () => {
      setAutoRotate(false);
      scene.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      scene.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}

function makeButton(label: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn';
  btn.textContent = label;
  return btn;
}
