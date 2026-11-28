import { FACE_IDS, FACE_ORIENTATIONS, SNAP_ROTATIONS } from '../../engine';
import type { CubeRotation, FaceId, Vec3 } from '../../engine';
import { viewRotationToCss } from './faceTransform';
import type { ViewRotation } from './faceTransform';

const DEG = Math.PI / 180;
const HOME_VIEW: ViewRotation = { rotateX: 22, rotateY: -36, rotateZ: 0 };
const MIN_ZOOM = 0.55;
const MAX_ZOOM = 1.8;
const DRAG_SENSITIVITY = 0.35;
const NUDGE = 15;
const TURN = 90;
/** Drag distance (px) past which a rotation-button drag becomes a 90° turn. */
const DRAG_THRESHOLD = 10;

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
  initialRotation?: ViewRotation;
}

export interface CubeControls {
  readonly hud: HTMLElement;
  setRotation(rotation: ViewRotation, animate: boolean): void;
  snapTo(face: FaceId): void;
  getRotation(): ViewRotation;
  dispose(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Rotate a vector by the orbit part (X/Y) of a rotation. */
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

/** The face whose normal most points at the viewer (Z roll does not change it). */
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
 * Drag-to-rotate, wheel zoom, diagonal-corner rotation buttons (tap = small
 * step, drag = 90° whole-face), Z roll, snap/focus and the on-screen HUD.
 * Pitch is intentionally unclamped so vertical rotation can continue.
 */
export function createCubeControls(options: CubeControlsOptions): CubeControls {
  const { cube, scene } = options;
  let rotation: ViewRotation = options.initialRotation ?? { ...HOME_VIEW };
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

  // Rotation buttons on the four diagonals around the board.
  // Layout (clockwise): top-left = up, top-right = right, bottom-right = down,
  // bottom-left = left. Tap = NUDGE; drag = TURN.
  const dpad = document.createElement('div');
  dpad.className = 'dpad';

  const upButton = makeDpadButton('ul', '↑', 'Rotate up (tap = 15°, drag = 90°)');
  bindStepButton(upButton, (amount) => rotateBy(amount, 0, 0));
  const rightButton = makeDpadButton('ur', '→', 'Rotate right (tap = 15°, drag = 90°)');
  bindStepButton(rightButton, (amount) => rotateBy(0, amount, 0));
  const downButton = makeDpadButton('dr', '↓', 'Rotate down (tap = 15°, drag = 90°)');
  bindStepButton(downButton, (amount) => rotateBy(-amount, 0, 0));
  const leftButton = makeDpadButton('dl', '←', 'Rotate left (tap = 15°, drag = 90°)');
  bindStepButton(leftButton, (amount) => rotateBy(0, -amount, 0));
  dpad.append(upButton, rightButton, downButton, leftButton);

  const controls = document.createElement('div');
  controls.className = 'controls';

  // Z roll (rotate the board in its own plane). Tap = small, drag = 90°.
  const zCcw = makeChip('⟲');
  zCcw.title = 'Roll board Z counter-clockwise (tap = 15°, drag = 90°)';
  bindStepButton(zCcw, (amount) => rotateBy(0, 0, amount));
  const zCw = makeChip('⟳');
  zCw.title = 'Roll board Z clockwise (tap = 15°, drag = 90°)';
  bindStepButton(zCw, (amount) => rotateBy(0, 0, -amount));
  const zPad = makePad('Board Z', [zCcw, zCw]);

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
  hint.textContent =
    'Drag to rotate · scroll to zoom · tap a corner arrow = 15°, drag it = 90° · keys 1–6 snap';

  controls.append(zPad, faceRow, toggleRow, hint);
  hud.append(brand, status, dpad, controls);

  // ---- transform ----
  function applyTransform(animate: boolean): void {
    cube.style.transition = animate
      ? 'transform 0.4s cubic-bezier(0.22, 0.85, 0.2, 1)'
      : 'none';
    cube.style.transform = `scale(${zoom}) ${viewRotationToCss(rotation)}`;
    updateStatus();
  }

  function setRotation(next: ViewRotation, animate: boolean): void {
    rotation = { ...next };
    applyTransform(animate);
  }

  function rotateBy(deltaX: number, deltaY: number, deltaZ: number): void {
    rotation = {
      rotateX: rotation.rotateX + deltaX,
      rotateY: rotation.rotateY + deltaY,
      rotateZ: rotation.rotateZ + deltaZ,
    };
    applyTransform(true);
  }

  function snapTo(face: FaceId): void {
    setAutoRotate(false);
    activeFace = face;
    const snap = SNAP_ROTATIONS[face];
    rotation = { rotateX: snap.rotateX, rotateY: snap.rotateY, rotateZ: 0 };
    applyTransform(true);
  }

  function showHome(): void {
    setAutoRotate(false);
    activeFace = null;
    rotation = { ...HOME_VIEW };
    applyTransform(true);
  }

  function setAutoRotate(enabled: boolean): void {
    autoRotate = enabled;
    if (enabled) {
      if (rafId === null) {
        const tick = (): void => {
          rotation = { ...rotation, rotateY: rotation.rotateY + 0.35 };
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
    const roll = ((Math.round(rotation.rotateZ) % 360) + 360) % 360;
    status.textContent = `Front: ${FACE_LABELS[front]} · Roll ${roll}°`;
    for (const [face, btn] of faceButtons) {
      btn.classList.toggle('is-active', activeFace === face);
    }
    homeButton.classList.toggle('is-active', activeFace === null);
    autoButton.classList.toggle('is-active', autoRotate);
  }

  // ---- rotation-button tap/drag gesture ----
  function bindStepButton(btn: HTMLButtonElement, apply: (amount: number) => void): void {
    let active = false;
    let triggered = false;
    let startX = 0;
    let startY = 0;

    btn.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      active = true;
      triggered = false;
      startX = event.clientX;
      startY = event.clientY;
      btn.classList.add('is-pressed');
      btn.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    btn.addEventListener('pointermove', (event) => {
      if (!active || triggered) return;
      if (Math.hypot(event.clientX - startX, event.clientY - startY) >= DRAG_THRESHOLD) {
        triggered = true;
        apply(TURN);
      }
    });

    const finish = (event: PointerEvent): void => {
      if (!active) return;
      active = false;
      btn.classList.remove('is-pressed');
      if (!triggered) {
        apply(NUDGE);
      }
      if (btn.hasPointerCapture(event.pointerId)) {
        btn.releasePointerCapture(event.pointerId);
      }
    };
    btn.addEventListener('pointerup', finish);
    btn.addEventListener('pointercancel', () => {
      active = false;
      btn.classList.remove('is-pressed');
    });
  }

  // ---- pointer drag on the board ----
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
    rotation = {
      ...rotation,
      rotateX: rotation.rotateX - dy * DRAG_SENSITIVITY,
      rotateY: rotation.rotateY + dx * DRAG_SENSITIVITY,
    };
    applyTransform(false);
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
    if (event.key === '0' || event.key === 'Escape') {
      showHome();
      event.preventDefault();
      return;
    }
    const amount = event.shiftKey ? TURN : NUDGE;
    switch (event.key) {
      case 'ArrowUp':
        rotateBy(amount, 0, 0);
        event.preventDefault();
        break;
      case 'ArrowDown':
        rotateBy(-amount, 0, 0);
        event.preventDefault();
        break;
      case 'ArrowLeft':
        rotateBy(0, -amount, 0);
        event.preventDefault();
        break;
      case 'ArrowRight':
        rotateBy(0, amount, 0);
        event.preventDefault();
        break;
      case 'z':
      case 'Z':
        rotateBy(0, 0, amount);
        event.preventDefault();
        break;
      case 'x':
      case 'X':
        rotateBy(0, 0, -amount);
        event.preventDefault();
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

function makeChip(label: string): HTMLButtonElement {
  const btn = makeButton(label);
  btn.classList.add('btn--chip');
  return btn;
}

function makeDpadButton(corner: string, glyph: string, title: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `dpad-btn dpad-${corner}`;
  btn.textContent = glyph;
  btn.title = title;
  btn.setAttribute('aria-label', title);
  return btn;
}

function makePad(labelText: string, buttons: readonly HTMLButtonElement[]): HTMLElement {
  const pad = document.createElement('div');
  pad.className = 'pad';

  const label = document.createElement('span');
  label.className = 'pad-label';
  label.textContent = labelText;
  pad.appendChild(label);

  const row = document.createElement('div');
  row.className = 'pad-buttons';
  row.append(...buttons);
  pad.appendChild(row);

  return pad;
}
