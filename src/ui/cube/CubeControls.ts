import { ScreenOrientation } from '@capacitor/screen-orientation';
import { createFlatNet } from '../flat/flatNet';
import type { FlatNet } from '../flat/flatNet';
import { FACE_IDS, SNAP_ROTATIONS, stepCardinal } from '../../engine';
import type { PlayerColor } from '../../engine';
import {
  bindingMap,
  comboFromEvent,
  describeCombo,
  loadPreferences,
  savePreferences,
  supportsOptionsUi,
} from '../preferences';
import type { Preferences } from '../preferences';
import type { Direction, FaceId, Square, Vec3 } from '../../engine';

/** 3×3 rotation matrix, row-major. */
type Mat3 = readonly [
  number, number, number,
  number, number, number,
  number, number, number,
];

const DEG = Math.PI / 180;

/** Home view (CSS space): slightly tilted so three faces show. */
const HOME_ORIENTATION: Mat3 = mat3FromEulerCss(-22, -36);

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.8;
const DRAG_SENSITIVITY = 0.35; // degrees per pixel for board drag
const SHIFT_SENSITIVITY = 0.35; // degrees per pixel for Shift + mouse
const SLIDER_SENSITIVITY = 0.6; // degrees per pixel for the arrow sliders
const NUDGE = 15; // tap step on a rotation button
const TURN = 90; // double-tap step on a rotation button
const DOUBLE_TAP_MS = 240; // window to detect a double-click
const TAP_THRESHOLD = 3; // px of movement below which a press is a tap

const FACE_LABELS = {
  north: 'North',
  south: 'South',
  east: 'East',
  west: 'West',
  top: 'Top',
  bottom: 'Bottom',
} as const satisfies Record<FaceId, string>;

/**
 * Face normals in CSS space (+x right, +y down, +z toward viewer). Used to work
 * out which face points at the viewer / at the top of the screen.
 */
const CSS_FACE_NORMALS = {
  north: { x: 0, y: 0, z: 1 },
  south: { x: 0, y: 0, z: -1 },
  east: { x: 1, y: 0, z: 0 },
  west: { x: -1, y: 0, z: 0 },
  top: { x: 0, y: -1, z: 0 },
  bottom: { x: 0, y: 1, z: 0 },
} as const satisfies Record<FaceId, Vec3>;

type EdgeKind = 'top' | 'bottom' | 'left' | 'right';

function isFaceId(value: string | undefined): value is FaceId {
  return value !== undefined && (FACE_IDS as readonly string[]).includes(value);
}

function isEdgeKind(value: string | undefined): value is EdgeKind {
  return value === 'top' || value === 'bottom' || value === 'left' || value === 'right';
}

function squareFromTarget(target: EventTarget | null): Square | null {
  if (!(target instanceof Element)) return null;
  const squareEl = target.closest<HTMLElement>('.board-square');
  const faceEl = squareEl?.closest<HTMLElement>('.face');
  if (!squareEl || !faceEl) return null;
  const face = faceEl.dataset.face;
  const row = squareEl.dataset.row;
  const col = squareEl.dataset.col;
  if (face === undefined || row === undefined || col === undefined) return null;
  if (!isFaceId(face)) return null;
  return { face, row: Number(row), col: Number(col) };
}

// ---------------------------------------------------------------------------
// Matrix helpers
// ---------------------------------------------------------------------------

function mat3Mul(a: Mat3, b: Mat3): Mat3 {
  const a00 = a[0];
  const a01 = a[1];
  const a02 = a[2];
  const a10 = a[3];
  const a11 = a[4];
  const a12 = a[5];
  const a20 = a[6];
  const a21 = a[7];
  const a22 = a[8];
  const b00 = b[0];
  const b01 = b[1];
  const b02 = b[2];
  const b10 = b[3];
  const b11 = b[4];
  const b12 = b[5];
  const b20 = b[6];
  const b21 = b[7];
  const b22 = b[8];
  return [
    a00 * b00 + a01 * b10 + a02 * b20,
    a00 * b01 + a01 * b11 + a02 * b21,
    a00 * b02 + a01 * b12 + a02 * b22,
    a10 * b00 + a11 * b10 + a12 * b20,
    a10 * b01 + a11 * b11 + a12 * b21,
    a10 * b02 + a11 * b12 + a12 * b22,
    a20 * b00 + a21 * b10 + a22 * b20,
    a20 * b01 + a21 * b11 + a22 * b21,
    a20 * b02 + a21 * b12 + a22 * b22,
  ];
}

function rotX(deg: number): Mat3 {
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

function rotY(deg: number): Mat3 {
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

function rotZ(deg: number): Mat3 {
  const r = deg * DEG;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

function axisRotation(axis: 'X' | 'Y' | 'Z', deg: number): Mat3 {
  if (axis === 'X') return rotX(deg);
  if (axis === 'Y') return rotY(deg);
  return rotZ(deg);
}

/** CSS-space orientation whose net rotation is rotateX(rx) rotateY(ry). */
function mat3FromEulerCss(rx: number, ry: number): Mat3 {
  return mat3Mul(rotX(rx), rotY(ry));
}

function mat3Apply(m: Mat3, v: Vec3): Vec3 {
  const [a, b, c, d, e, f, g, h, i] = m;
  return {
    x: a * v.x + b * v.y + c * v.z,
    y: d * v.x + e * v.y + f * v.z,
    z: g * v.x + h * v.y + i * v.z,
  };
}

function mat3Transpose(m: Mat3): Mat3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

function mat3Det(m: Mat3): number {
  return (
    m[0] * (m[4] * m[8] - m[5] * m[7]) -
    m[1] * (m[3] * m[8] - m[5] * m[6]) +
    m[2] * (m[3] * m[7] - m[4] * m[6])
  );
}

/** Serialize a 3×3 rotation (+ uniform scale) as a CSS `matrix3d` string. */
function mat3ToCss(m: Mat3, scale: number): string {
  const [a, b, c, d, e, f, g, h, i] = m;
  const s = scale;
  // matrix3d is column-major.
  return `matrix3d(${s * a},${s * d},${s * g},0, ${s * b},${s * e},${s * h},0, ${s * c},${s * f},${s * i},0, 0,0,0,1)`;
}

/** Orientation that brings a face flat-on to the viewer (CSS space). */
function snapOrientation(face: FaceId): Mat3 {
  const snap = SNAP_ROTATIONS[face];
  return mat3FromEulerCss(-snap.rotateX, snap.rotateY);
}

function frontFaceId(orientation: Mat3): FaceId {
  let best: FaceId = 'north';
  let bestZ = -Infinity;
  for (const face of FACE_IDS) {
    const z = mat3Apply(orientation, CSS_FACE_NORMALS[face]).z;
    if (z > bestZ) {
      bestZ = z;
      best = face;
    }
  }
  return best;
}

/** Faces currently pointing at the viewer, strongest first (used for badges). */
/**
 * The home view's three face normals. Every corner view is built by rotating a
 * corner's three face normals onto these three directions, so each corner view
 * is a fixed matrix that always shows exactly its three kingdoms in the same
 * arrangement as the home view (top face up, the two belt faces below).
 */
const HOME_NORMALS = {
  top: mat3Apply(HOME_ORIENTATION, CSS_FACE_NORMALS.top),
  north: mat3Apply(HOME_ORIENTATION, CSS_FACE_NORMALS.north),
  east: mat3Apply(HOME_ORIENTATION, CSS_FACE_NORMALS.east),
};

/** The 8 cube corners: an up face (Top/Bottom) plus two adjacent belt faces. */
const CORNER_DEFS = [
  { up: 'top', a: 'north', b: 'east' },
  { up: 'top', a: 'east', b: 'south' },
  { up: 'top', a: 'south', b: 'west' },
  { up: 'top', a: 'west', b: 'north' },
  { up: 'bottom', a: 'north', b: 'east' },
  { up: 'bottom', a: 'east', b: 'south' },
  { up: 'bottom', a: 'south', b: 'west' },
  { up: 'bottom', a: 'west', b: 'north' },
] as const satisfies readonly { up: FaceId; a: FaceId; b: FaceId }[];

/** Fixed rotation that maps a corner's three normals onto the home directions. */
function frameRotation(up: FaceId, a: FaceId, b: FaceId): Mat3 {
  const nUp = CSS_FACE_NORMALS[up];
  const nA = CSS_FACE_NORMALS[a];
  const nB = CSS_FACE_NORMALS[b];
  const local: Mat3 = [nUp.x, nA.x, nB.x, nUp.y, nA.y, nB.y, nUp.z, nA.z, nB.z];
  const target: Mat3 = [
    HOME_NORMALS.top.x,
    HOME_NORMALS.north.x,
    HOME_NORMALS.east.x,
    HOME_NORMALS.top.y,
    HOME_NORMALS.north.y,
    HOME_NORMALS.east.y,
    HOME_NORMALS.top.z,
    HOME_NORMALS.north.z,
    HOME_NORMALS.east.z,
  ];
  return mat3Mul(target, mat3Transpose(local));
}

function cornerViewDef(index: number): {
  orientation: Mat3;
  label: string;
  title: string;
  corner: Vec3;
} {
  const def = CORNER_DEFS[index];
  if (!def) throw new Error(`Unknown corner index ${index}`);
  let orientation = frameRotation(def.up, def.a, def.b);
  // Mirror-free: if the assignment is left-handed, swap the two belt faces.
  if (mat3Det(orientation) < 0) orientation = frameRotation(def.up, def.b, def.a);
  const nUp = CSS_FACE_NORMALS[def.up];
  const nA = CSS_FACE_NORMALS[def.a];
  const nB = CSS_FACE_NORMALS[def.b];
  return {
    orientation,
    label: [def.a, def.b, def.up].map((face) => FACE_LABELS[face].slice(0, 1)).join('·'),
    title: [def.a, def.b, def.up].map((face) => FACE_LABELS[face]).join(' + '),
    corner: { x: nUp.x + nA.x + nB.x, y: nUp.y + nA.y + nB.y, z: nUp.z + nA.z + nB.z },
  };
}

const CORNER_VIEWS = CORNER_DEFS.map((_, index) => cornerViewDef(index));

/**
 * Keyboard shortcuts for the 8 multi-kingdom views. The 2x2 grid a/s/z/x
 * follows the four corners of the Top face as seen from above (NW, NE, SW, SE);
 * holding Shift selects the matching corner of the Bottom face.
 */
const CORNER_HOTKEYS: Readonly<Record<string, number>> = {
  a: 3,
  s: 0,
  z: 2,
  x: 1,
  'shift+a': 7,
  'shift+s': 4,
  'shift+z': 6,
  'shift+x': 5,
};

const CORNER_HOTKEY_LABELS: readonly string[] = [
  'S',
  'X',
  'Z',
  'A',
  'Shift+S',
  'Shift+X',
  'Shift+Z',
  'Shift+A',
];

function topFaceId(orientation: Mat3): FaceId {
  let best: FaceId = 'top';
  let bestY = Infinity;
  for (const face of FACE_IDS) {
    const y = mat3Apply(orientation, CSS_FACE_NORMALS[face]).y;
    if (y < bestY) {
      bestY = y;
      best = face;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

/** A slider button: drag scrubs one axis; a tap nudges by NUDGE degrees. */
interface SliderSpec {
  readonly axis: 'X' | 'Y' | 'Z';
  /** Drag component used by the slider. */
  readonly dragAxis: 'dx' | 'dy';
  /** Sign applied to drag movement. */
  readonly dragSign: 1 | -1;
  /** Rotation sign applied on a tap. */
  readonly tapSign: 1 | -1;
}

export interface CubeControlsOptions {
  /** Desktop options entry (hidden on touch/narrow screens). */
  onOpenOptions?: () => void;
  cube: HTMLElement;
  scene: HTMLElement;
  /** Called on a tap (not a drag) on a board square. */
  onSquareTap?: (square: Square) => void;
  /** Whose turn it is (drives the auto-focus player perspective). */
  getActivePlayer?: () => PlayerColor;
  /** The bot's colour in a solo game (null for hot-seat/demo). */
  getBotColor?: () => PlayerColor | null;
  /** Open the in-game menu (resign/draw/back to menu). */
  onMenu?: () => void;
}

export interface CubeControls {
  readonly hud: HTMLElement;
  snapTo(face: FaceId): void;
  /** Return to the angled 3D "home" view. */
  resetView(): void;
  /** When true, snapped boards are rotated 180° (Black's perspective). */
  setFlip(flip: boolean): void;
  /** Auto-focus: animate to the board of the last move (no-op when disabled). */
  followMove(face: FaceId): void;
  /** Double-tap on an empty square: lock/focus that kingdom (toggle back to the 3D view). */
  focusSquare(square: Square): void;
  /** Apply the options screen's preferences (keys, sizes, button order). */
  applyPreferences(preferences: Preferences): void;
  /** Highlight the HUD plane button + face where the last move was played. */
  highlightPlane(face: FaceId | null): void;
  dispose(): void;
}

/**
 * Screen-space (matrix) cube orientation so controls never invert: every
 * rotation is applied about a fixed screen axis, independent of the current
 * orientation. Rotation buttons are drag sliders (tap = 15° nudge), the board
 * can be dragged directly, and holding Shift + moving the mouse rotates.
 */
export function createCubeControls(options: CubeControlsOptions): CubeControls {
  const { cube, scene } = options;
  let orientation: Mat3 = HOME_ORIENTATION;
  let preferences = loadPreferences();
  let keyMap = bindingMap(preferences);
  let zoom = 1;
  let autoRotate = false;
  let flipped = false;
  /**
   * Auto-focus: follow play — orient to the player to move and animate the
   * cube to the board of the last move. Persisted per device; toggled by the
   * HUD button.
   */
  const AUTO_FOCUS_KEY = 'kingdoms.autoFocus';
  let autoFocus = true;
  try {
    autoFocus = window.localStorage.getItem(AUTO_FOCUS_KEY) !== '0';
  } catch {
    /* storage unavailable */
  }
  let rafId: number | null = null;
  let dragging = false;
  let sliderActive = false;
  let lastX = 0;
  let lastY = 0;
  let shiftLast: { x: number; y: number } | null = null;
  let activeFace: FaceId | null = null;
  const activePointers = new Map<number, { x: number; y: number }>();
  let pinchStartDistance = 0;
  let pinchStartZoom = 1;
  /** Two-finger twist: last angle between the two touches (radians). */
  let pinchLastAngle = 0;
  /** Suppresses tap actions briefly after a two-finger gesture. */
  let multiTouchUntil = 0;
  /** Ignores view-button taps while a view change is animating. */
  let viewChangeAt = 0;
  const VIEW_COOLDOWN = 340;
  /**
   * The 2D flat-net view is temporarily disabled in the UI. The renderer and
   * its wiring stay in place (src/ui/flat/*) so it can be continued later —
   * flip this to `true` to bring the "2D view" button and preference back.
   */
  const FLAT_VIEW_ENABLED = false;
  /** Single running layout-follow loop (avoids stacking RAF loops). */
  let layoutRaf: number | null = null;
  /** 2D flat net view (all six boards unfolded). */
  let flatMode = false;
  let flatNet: FlatNet | null = null;
  let downSquare: Square | null = null;
  /** Kingdom across the green edge arrow the pointer went down on, if any. */
  let downEdgeTarget: FaceId | null = null;
  let downStartX = 0;
  let downStartY = 0;

  // Face elements let us show the green edge indicators on the dominant face.
  const faceElements = new Map<FaceId, HTMLElement>();
  for (const el of cube.querySelectorAll<HTMLElement>('.face')) {
    const faceId = el.dataset.face;
    if (isFaceId(faceId)) {
      faceElements.set(faceId, el);
    }
  }

  // ---- HUD ----
  const hud = document.createElement('div');
  hud.className = 'hud';

  const brand = document.createElement('div');
  brand.className = 'brand';
  brand.textContent = 'KINGDOMS';

  const status = document.createElement('div');
  status.className = 'status';

  // Arrows at the four sides of the board; "rotate" (Z) buttons on the top
  // diagonals. All are drag sliders (tap = nudge).
  const dpad = document.createElement('div');
  dpad.className = 'dpad';

  const upButton = makeDpadButton('up', '↑', 'Up — drag to rotate, tap to nudge');
  bindSlider(upButton, { axis: 'X', dragAxis: 'dy', dragSign: 1, tapSign: -1 });
  const downButton = makeDpadButton('down', '↓', 'Down — drag to rotate, tap to nudge');
  bindSlider(downButton, { axis: 'X', dragAxis: 'dy', dragSign: 1, tapSign: 1 });
  const leftButton = makeDpadButton('left', '←', 'Left — drag to rotate, tap to nudge');
  bindSlider(leftButton, { axis: 'Y', dragAxis: 'dx', dragSign: 1, tapSign: -1 });
  const rightButton = makeDpadButton('right', '→', 'Right — drag to rotate, tap to nudge');
  bindSlider(rightButton, { axis: 'Y', dragAxis: 'dx', dragSign: 1, tapSign: 1 });

  const zCcwButton = makeDpadButton('rotate-l', '⟲', 'Rotate Z counter-clockwise — drag / tap');
  bindSlider(zCcwButton, { axis: 'Z', dragAxis: 'dx', dragSign: 1, tapSign: -1 });
  const zCwButton = makeDpadButton('rotate-r', '⟳', 'Rotate Z clockwise — drag / tap');
  bindSlider(zCwButton, { axis: 'Z', dragAxis: 'dx', dragSign: 1, tapSign: 1 });

  const dpadIds: [HTMLButtonElement, string][] = [
    [zCcwButton, 'dpad:ccw'],
    [upButton, 'dpad:up'],
    [zCwButton, 'dpad:cw'],
    [downButton, 'dpad:down'],
    [leftButton, 'dpad:left'],
    [rightButton, 'dpad:right'],
  ];
  for (const [button, id] of dpadIds) button.dataset.arrange = id;
  dpad.append(zCcwButton, upButton, zCwButton, downButton, leftButton, rightButton);

  const controls = document.createElement('div');
  controls.className = 'controls';

  const faceRow = document.createElement('div');
  faceRow.className = 'btn-row';
  const faceButtons = new Map<FaceId, HTMLButtonElement>();
  for (const face of FACE_IDS) {
    const btn = makeButton(FACE_LABELS[face]);
    btn.dataset.arrange = `plane:${face}`;
    btn.addEventListener('click', () => {
      if (viewChangeLocked()) return;
      snapTo(face);
    });
    faceButtons.set(face, btn);
    faceRow.appendChild(btn);
  }
  const homeButton = makeButton('3D view');
  homeButton.dataset.arrange = 'plane:3d';
  homeButton.addEventListener('click', () => {
    if (viewChangeLocked()) return;
    showHome();
  });
  faceRow.appendChild(homeButton);

  const toggleRow = document.createElement('div');
  toggleRow.className = 'btn-row';
  const autoButton = makeButton('Auto-rotate');
  autoButton.dataset.arrange = 'auto-rotate';
  autoButton.addEventListener('click', () => setAutoRotate(!autoRotate));
  const autoFocusButton = makeButton('Auto-focus');
  autoFocusButton.dataset.arrange = 'auto-focus';
  autoFocusButton.title = 'Orient to the player to move and animate to the last move';
  autoFocusButton.setAttribute('aria-label', autoFocusButton.title);
  autoFocusButton.classList.toggle('is-active', autoFocus);
  autoFocusButton.addEventListener('click', () => setAutoFocus(!autoFocus));
  // Touch devices (and iOS, which has no back button) need a visible entry
  // point to the in-game menu.
  const menuButton = makeButton('☰ Menu');
  menuButton.dataset.arrange = 'game:menu';
  menuButton.title = 'Game menu: resign, draw, back to menu';
  menuButton.setAttribute('aria-label', menuButton.title);
  menuButton.addEventListener('click', () => options.onMenu?.());
  const viewModeButton = makeButton('2D view');
  viewModeButton.dataset.arrange = 'view-mode';
  viewModeButton.title = 'Flat net: all six boards unfolded and playable';
  viewModeButton.setAttribute('aria-label', viewModeButton.title);
  viewModeButton.addEventListener('click', () => toggleViewMode());
  if (FLAT_VIEW_ENABLED) {
    toggleRow.append(autoButton, autoFocusButton, menuButton, viewModeButton);
  } else {
    // Keep the element (and the flat-net wiring) for later, but out of the HUD.
    viewModeButton.hidden = true;
    toggleRow.append(autoButton, autoFocusButton, menuButton);
  }

  // 8 corner-view buttons: each shows several kingdoms at once. They are
  // positioned next to the cube's projected left/right edges and follow the
  // cube as it rotates (see layoutCornerButtons).
  const cornerNav = document.createElement('div');
  cornerNav.className = 'corner-nav';
  const cornerButtons: { btn: HTMLButtonElement; corner: Vec3 }[] = [];
  CORNER_VIEWS.forEach((view, index) => {
    const btn = makeButton(view.label);
    btn.classList.add('corner-btn');
    btn.title = `View ${view.title} (${CORNER_HOTKEY_LABELS[index] ?? ''})`;
    btn.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (performance.now() < multiTouchUntil) return;
      if (viewChangeLocked()) return;
      // Fixed-to-cube: press activates immediately (settling can't swallow it).
      if (preferences.cornerLayout !== 'free') {
        setCornerViewByIndex(index);
        return;
      }
      // Free layout: drag to move, tap to activate.
      const startX = event.clientX;
      const startY = event.clientY;
      const rect = btn.getBoundingClientRect();
      const startLeft = rect.left + rect.width / 2;
      const startTop = rect.top + rect.height / 2;
      let moved = false;
      btn.setPointerCapture(event.pointerId);
      const onMove = (moveEvent: PointerEvent): void => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        moved = true;
        const x = Math.min(0.98, Math.max(0.02, (startLeft + dx) / window.innerWidth));
        const y = Math.min(0.98, Math.max(0.02, (startTop + dy) / window.innerHeight));
        btn.style.left = `${x * window.innerWidth}px`;
        btn.style.top = `${y * window.innerHeight}px`;
        preferences.cornerPositions[String(index)] = { x, y };
      };
      const finish = (): void => {
        btn.removeEventListener('pointermove', onMove);
        btn.removeEventListener('pointerup', finish);
        btn.removeEventListener('pointercancel', finish);
        if (moved) savePreferences(preferences);
        else setCornerViewByIndex(index);
      };
      btn.addEventListener('pointermove', onMove);
      btn.addEventListener('pointerup', finish);
      btn.addEventListener('pointercancel', finish);
    });
    cornerNav.appendChild(btn);
    cornerButtons.push({ btn, corner: view.corner });
  });

  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent =
    'Drag board to rotate · Shift+drag = Z roll · 1-6 faces · 0 = 3D view · a/s/z/x = Top corner views · Shift+a/s/z/x = Bottom corner views · tap a green edge arrow = switch kingdoms · double-tap an empty square = focus its kingdom';

  controls.append(faceRow, toggleRow, hint);
  hud.append(brand, status, dpad, controls, cornerNav);

  // Options / key-binding gear (desktop only; phones get a simplified UI later).
  if (options.onOpenOptions && supportsOptionsUi()) {
    const gear = document.createElement('button');
    gear.type = 'button';
    gear.className = 'btn hud-gear';
    gear.dataset.arrange = 'options-gear';
    gear.textContent = '⚙';
    gear.title = 'Options — key bindings, indicator sizes, button order';
    gear.setAttribute('aria-label', gear.title);
    gear.addEventListener('click', () => options.onOpenOptions?.());
    hud.appendChild(gear);
  }

  // ---- transformed overlay layout (corner-view buttons) ----
  function parseMatrix3d(value: string): readonly number[] | null {
    const match = /matrix3d\(([^)]+)\)/.exec(value);
    if (!match || match[1] === undefined) return null;
    return match[1].split(',').map((part) => Number.parseFloat(part));
  }

  function projectionFrame(): {
    centerX: number;
    centerY: number;
    originX: number;
    originY: number;
    perspective: number;
    half: number;
    matrix: readonly number[] | null;
  } {
    const rect = scene.getBoundingClientRect();
    const style = getComputedStyle(scene);
    const perspective = Math.max(1, Number.parseFloat(style.perspective) || 1600);
    const padBottom = Number.parseFloat(style.paddingBottom) || 0;
    const parts = style.perspectiveOrigin.split(/\s+/);
    const originValue = (raw: string | undefined, size: number, fallback: number): number => {
      if (!raw) return fallback;
      const n = Number.parseFloat(raw);
      if (Number.isNaN(n)) return fallback;
      return raw.trim().endsWith('%') ? (n / 100) * size : n;
    };
    return {
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + (rect.height - padBottom) / 2,
      perspective,
      originX: rect.left + originValue(parts[0], rect.width, rect.width / 2),
      originY: rect.top + originValue(parts[1], rect.height, rect.height / 2),
      half: (Number.parseFloat(getComputedStyle(cube).width) || 500) / 2,
      matrix: parseMatrix3d(getComputedStyle(cube).transform),
    };
  }

  /**
   * Place the 8 corner-view buttons just outside the cube's projected left and
   * right edges. A corner goes to the side of the screen it projects on, and
   * the buttons spread down that edge, so they drift / swap sides with the cube.
   */
  function applyCornerPositions(): void {
    cornerButtons.forEach((entry, index) => {
      const pos = preferences.cornerPositions[String(index)];
      if (!pos) return;
      entry.btn.style.left = `${pos.x * window.innerWidth}px`;
      entry.btn.style.top = `${pos.y * window.innerHeight}px`;
    });
  }

  function layoutCornerButtons(): void {
    if (flatMode) return;
    if (preferences.cornerLayout === 'free') {
      applyCornerPositions();
      return;
    }
    const frame = projectionFrame();
    const project = (local: Vec3): { x: number; y: number } => {
      let x = local.x;
      let y = local.y;
      let z = local.z;
      const m = frame.matrix;
      if (m) {
        const nx = (m[0] ?? 1) * x + (m[4] ?? 0) * y + (m[8] ?? 0) * z;
        const ny = (m[1] ?? 0) * x + (m[5] ?? 1) * y + (m[9] ?? 0) * z;
        const nz = (m[2] ?? 0) * x + (m[6] ?? 0) * y + (m[10] ?? 1) * z;
        x = nx;
        y = ny;
        z = nz;
      }
      const qx = frame.centerX + x - frame.originX;
      const qy = frame.centerY + y - frame.originY;
      const scale = frame.perspective / (frame.perspective - z);
      return { x: frame.originX + qx * scale, y: frame.originY + qy * scale };
    };

    const clamp = (value: number, min: number, max: number): number =>
      Math.min(max, Math.max(min, value));
    const mobile = window.matchMedia?.('(max-width: 760px), (pointer: coarse)').matches ?? false;
    const marginX = mobile ? 24 : 34;
    const marginTop = mobile ? 96 : 26;
    // Keep the bottom-corner buttons above the plane switcher / auto-rotate row.
    const marginBottom = mobile ? 232 : 170;
    const bottomLimit = window.innerHeight - marginBottom;
    const positions = cornerButtons.map((entry) => {
      const point = project({
        x: entry.corner.x * frame.half,
        y: entry.corner.y * frame.half,
        z: entry.corner.z * frame.half,
      });
      const dx = point.x - frame.centerX;
      const dy = point.y - frame.centerY;
      const distance = Math.hypot(dx, dy) || 1;
      // Push just past the 48px edge shifters so the button sits in the gap.
      const push = mobile ? 40 : 52;
      return {
        x: clamp(point.x + (dx / distance) * push, marginX, window.innerWidth - marginX),
        y: clamp(point.y + (dy / distance) * push, marginTop, bottomLimit),
      };
    });
    // Push apart buttons that project on top of each other (near/far corners).
    for (let pass = 0; pass < 4; pass += 1) {
      for (let i = 0; i < positions.length; i += 1) {
        for (let j = i + 1; j < positions.length; j += 1) {
          const a = positions[i];
          const b = positions[j];
          if (!a || !b) continue;
          const minDx = mobile ? 54 : 78;
          const minDy = mobile ? 30 : 36;
          if (Math.abs(a.x - b.x) < minDx && Math.abs(a.y - b.y) < minDy) {
            b.y = clamp(b.y + minDy, marginTop, bottomLimit);
          }
        }
      }
    }
    cornerButtons.forEach((entry, index) => {
      const pos = positions[index];
      if (!pos) return;
      entry.btn.style.left = `${pos.x}px`;
      entry.btn.style.top = `${pos.y}px`;
    });
  }

  function followLayout(durationMs: number): void {
    if (layoutRaf !== null) cancelAnimationFrame(layoutRaf);
    const until = performance.now() + durationMs;
    const step = (): void => {
      layoutCornerButtons();
      layoutRaf = performance.now() < until ? requestAnimationFrame(step) : null;
    };
    layoutRaf = requestAnimationFrame(step);
  }

  function runAction(action: string): void {
    if (action === 'home') {
      showHome();
      return;
    }
    if (action.startsWith('face:')) {
      const face = action.slice('face:'.length);
      if (isFaceId(face)) snapTo(face);
      return;
    }
    if (action.startsWith('corner:')) {
      setCornerViewByIndex(Number(action.slice('corner:'.length)));
    }
  }

  function updateHint(): void {
    const faceKeys = FACE_IDS.map((face) => describeCombo(preferences.bindings[`face:${face}`] ?? '—')).join('/');
    const cornerKeys = [
      preferences.bindings['corner:0'],
      preferences.bindings['corner:1'],
      preferences.bindings['corner:2'],
      preferences.bindings['corner:3'],
    ]
      .map((combo) => describeCombo(combo ?? ''))
      .join('/');
    hint.textContent = `Drag to rotate · Shift+drag = Z roll · ${faceKeys} = faces · ${cornerKeys} (+Shift) = corner views · tap a green edge arrow to switch kingdoms · double-tap an empty square to focus it`;
  }

  /** Apply options: key bindings, indicator sizes and plane-button order. */
  async function applyOrientationPreference(
    mode: Preferences['orientation'],
  ): Promise<void> {
    try {
      if (mode === 'auto') await ScreenOrientation.unlock();
      else await ScreenOrientation.lock({ orientation: mode });
    } catch {
      /* not supported on this platform (e.g. desktop web) */
    }
  }

  function applyPreferences(next: Preferences): void {
    const flipPreferenceChanged = next.flipAsBlack !== preferences.flipAsBlack;
    preferences = next;
    keyMap = bindingMap(next);
    if (flipPreferenceChanged && !next.flipAsBlack && flipped) {
      setFlip(false);
    }
    document.body.classList.toggle('no-edge-arrows', !next.showEdgeArrows);
    document.body.classList.toggle('no-dpad', !next.showDpad);
    void applyOrientationPreference(next.orientation);
    if (FLAT_VIEW_ENABLED) {
      if (next.viewMode !== (flatMode ? '2d' : '3d')) setViewMode(next.viewMode);
    } else if (flatMode) {
      // A saved 2D preference from before the view was hidden must not stick.
      setViewMode('3d');
    }
    scene.style.setProperty('--arrow-scale', String(next.arrowScale));
    hud.style.setProperty('--corner-scale', String(next.cornerScale));
    const ordered = next.planeOrder
      .map((face) => faceButtons.get(face))
      .filter((btn): btn is HTMLButtonElement => btn !== undefined);
    for (const btn of ordered) faceRow.appendChild(btn);
    faceRow.appendChild(homeButton);
    cornerButtons.forEach((entry, index) => {
      const view = CORNER_VIEWS[index];
      if (!view) return;
      entry.btn.textContent = next.cornerLabels === 'full' ? view.title : view.label;
      entry.btn.title = `View ${view.title} (${CORNER_HOTKEY_LABELS[index] ?? ''})`;
    });
    updateHint();
    if (next.cornerLayout === 'free') applyCornerPositions();
    else layoutCornerButtons();
  }

  // ---- transform ----
  /** Keep glyphs upright: roll each face 180° when its local "up" points down. */
  function updatePieceRolls(): void {
    for (const [faceId, el] of faceElements) {
      const snap = SNAP_ROTATIONS[faceId];
      const faceRotation = mat3FromEulerCss(snap.rotateX, -snap.rotateY);
      const total = mat3Mul(orientation, faceRotation);
      const up = mat3Apply(total, { x: 0, y: -1, z: 0 });
      el.style.setProperty('--piece-roll', up.y > 0 ? '180deg' : '0deg');
    }
  }

  function ensureFlatNet(): FlatNet {
    if (flatNet) return flatNet;
    flatNet = createFlatNet({
      faces: faceElements,
      onSquareTap: (face, row, col) => options.onSquareTap?.({ face, row, col }),
    });
    (scene.parentElement ?? document.body).append(flatNet.element);
    return flatNet;
  }

  function setViewMode(mode: '3d' | '2d'): void {
    const next = mode === '2d';
    if (next === flatMode) return;
    flatMode = next;
    setAutoRotate(false);
    clearCornerActive();
    hud.classList.toggle('hud--flat', flatMode);
    viewModeButton.textContent = flatMode ? '3D board' : '2D view';
    viewModeButton.classList.toggle('is-active', flatMode);
    if (flatMode) {
      const net = ensureFlatNet();
      net.setActive(true);
      net.element.hidden = false;
      net.setFlipped(flipped);
      net.focusFace(activeFace ?? 'north');
      scene.classList.add('is-flat-hidden');
    } else {
      scene.classList.remove('is-flat-hidden');
      if (flatNet) {
        flatNet.setActive(false);
        flatNet.element.hidden = true;
      }
      zoom = 1;
      viewChangeAt = performance.now();
      activeFace = null;
      orientation = homeOrientation();
      applyOrientation(true);
    }
    updateStatus();
  }

  function toggleViewMode(): void {
    setViewMode(flatMode ? '3d' : '2d');
    preferences = { ...preferences, viewMode: flatMode ? '2d' : '3d' };
    savePreferences(preferences);
  }

  function applyOrientation(animate: boolean, durationMs = 300): void {
    if (flatMode) {
      updateStatus();
      return;
    }
    cube.style.transition = animate
      ? `transform ${durationMs}ms cubic-bezier(0.22, 0.85, 0.2, 1)`
      : 'none';
    cube.style.transform = mat3ToCss(orientation, zoom);
    cube.classList.toggle('is-flipped', viewFlip());
    updatePieceRolls();
    updateStatus();
    layoutCornerButtons();
    if (animate) followLayout(durationMs);
  }

  /** Rotate the cube about a fixed SCREEN axis (premultiply). */
  function screenRotate(axis: 'X' | 'Y' | 'Z', deg: number): void {
    orientation = mat3Mul(axisRotation(axis, deg), orientation);
  }

  function viewChangeLocked(): boolean {
    return performance.now() - viewChangeAt < VIEW_COOLDOWN;
  }

  function setCornerView(next: Mat3): void {
    setAutoRotate(false);
    activeFace = null;
    viewChangeAt = performance.now();
    orientation = viewFlip() ? mat3Mul(rotZ(180), next) : next;
    applyOrientation(true);
  }

  function clearCornerActive(): void {
    for (const entry of cornerButtons) entry.btn.classList.remove('is-active');
  }

  /** Activate one of the 8 multi-kingdom views and mark its button. */
  function setCornerViewByIndex(index: number): void {
    const view = CORNER_VIEWS[index];
    if (!view) return;
    setCornerView(view.orientation);
    cornerButtons.forEach((entry, i) => entry.btn.classList.toggle('is-active', i === index));
  }

  function snapTo(face: FaceId): void {
    setAutoRotate(false);
    clearCornerActive();
    viewChangeAt = performance.now();
    activeFace = face;
    if (flatMode) {
      flatNet?.focusFace(face);
      updateStatus();
      return;
    }
    const base = snapOrientation(face);
    orientation = viewFlip() ? mat3Mul(rotZ(180), base) : base;
    applyOrientation(true);
  }

  /** The home/3D view in the current perspective (rotated 180° for Black). */
  function homeOrientation(): Mat3 {
    return viewFlip() ? mat3Mul(rotZ(180), HOME_ORIENTATION) : HOME_ORIENTATION;
  }

  function setFlip(flip: boolean): void {
    // The player may prefer to keep White's perspective even as Black.
    const effective = flip && preferences.flipAsBlack;
    if (effective === flipped) {
      cube.classList.toggle('is-flipped', viewFlip());
      flatNet?.setFlipped(effective);
      return;
    }
    flipped = effective;
    cube.classList.toggle('is-flipped', viewFlip());
    flatNet?.setFlipped(effective);
    if (activeFace) {
      snapTo(activeFace);
    } else {
      // The 3D view must respect the playing side too, otherwise a Black player
      // is pinned to White-at-the-bottom until they snap to a face.
      orientation = homeOrientation();
      applyOrientation(true);
    }
    updateStatus();
  }

  /**
   * Effective view flip when auto-focus is on: stay on the human player's side
   * in a solo game (so the board doesn't turn for the bot), otherwise follow
   * the player to move (hot-seat / demo).
   */
  function viewFlip(): boolean {
    if (!autoFocus) return flipped;
    const botColor = options.getBotColor?.() ?? null;
    const player =
      botColor === null
        ? (options.getActivePlayer?.() ?? 'white')
        : botColor === 'white'
          ? 'black'
          : 'white';
    return player === 'black';
  }

  function setAutoFocus(enabled: boolean): void {
    if (enabled === autoFocus) return;
    autoFocus = enabled;
    autoFocusButton.classList.toggle('is-active', autoFocus);
    try {
      window.localStorage.setItem(AUTO_FOCUS_KEY, autoFocus ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
    updateStatus();
  }

  /**
   * Auto-focus on a move: animate the cube to the destination board, seen from
   * the side of the player who is now to move.
   */
  function followMove(face: FaceId): void {
    if (!autoFocus || flatMode) return;
    const botColor = options.getBotColor?.() ?? null;
    const active = options.getActivePlayer?.() ?? 'white';
    // No need to swing the board while it's the opponent's turn.
    if (botColor !== null && active === botColor) return;
    setAutoRotate(false);
    clearCornerActive();
    viewChangeAt = performance.now();
    activeFace = face;
    focusLock = null;
    const base = snapOrientation(face);
    orientation = viewFlip() ? mat3Mul(rotZ(180), base) : base;
    applyOrientation(true, 420);
  }

  let focusLock: FaceId | null = null;
  const FOCUS_ZOOM = 1.45;

  /** Double-tap on an empty square: snap that kingdom upright and zoom in. */
  function focusSquare(square: Square): void {
    if (flatMode) {
      activeFace = square.face;
      flatNet?.focusFace(square.face);
      updateStatus();
      return;
    }
    if (focusLock === square.face && zoom > 1.1) {
      focusLock = null;
      zoom = 1;
      showHome();
      return;
    }
    setAutoRotate(false);
    clearCornerActive();
    viewChangeAt = performance.now();
    activeFace = square.face;
    const base = snapOrientation(square.face);
    orientation = viewFlip() ? mat3Mul(rotZ(180), base) : base;
    zoom = Math.min(MAX_ZOOM, FOCUS_ZOOM);
    focusLock = square.face;
    applyOrientation(true);
    updateStatus();
  }

  function highlightPlane(face: FaceId | null): void {
    for (const [id, btn] of faceButtons) btn.classList.toggle('is-last-move', id === face);
    for (const [id, el] of faceElements) el.classList.toggle('is-last-move', id === face);
  }

  function showHome(): void {
    setAutoRotate(false);
    clearCornerActive();
    viewChangeAt = performance.now();
    activeFace = null;
    if (flatMode) {
      setViewMode('3d');
      preferences = { ...preferences, viewMode: '3d' };
      savePreferences(preferences);
      return;
    }
    orientation = homeOrientation();
    applyOrientation(true);
  }

  /** The kingdom on the other side of the board edge. */
  function adjacentFace(face: FaceId, edge: EdgeKind): FaceId {
    const start =
      edge === 'top'
        ? { row: 0, col: 3 }
        : edge === 'bottom'
          ? { row: 7, col: 3 }
          : edge === 'left'
            ? { row: 3, col: 0 }
            : { row: 3, col: 7 };
    const direction: Direction =
      edge === 'top' ? 'UP' : edge === 'bottom' ? 'DOWN' : edge === 'left' ? 'LEFT' : 'RIGHT';
    return stepCardinal(face, start.row, start.col, direction).square.face;
  }

  /** Single-tap on a green edge arrow: switch to the kingdom across that edge. */
  function bindEdgeNav(strip: HTMLElement, face: FaceId, edge: EdgeKind): void {
    const target = adjacentFace(face, edge);
    strip.title = `Go to the ${FACE_LABELS[target]} kingdom`;
    strip.setAttribute('aria-label', strip.title);
    strip.addEventListener('click', (event) => {
      event.stopPropagation();
      if (performance.now() < multiTouchUntil) return;
      if (viewChangeLocked()) return;
      snapTo(target);
    });
  }

  /**
   * The kingdom a pointer-down lands on through a green edge arrow.
   * The scene captures the pointer, so pointer events are retargeted to the
   * scene and the arrow's own `click` never fires — the tap is resolved here.
   */
  function edgeTargetFrom(target: EventTarget | null): FaceId | null {
    if (!(target instanceof Element)) return null;
    const strip = target.closest<HTMLElement>('.edge-indicator');
    if (!strip) return null;
    const face = strip.closest<HTMLElement>('.face')?.dataset.face;
    const edge = strip.dataset.edge;
    if (face === undefined || !isFaceId(face) || !isEdgeKind(edge)) return null;
    return adjacentFace(face, edge);
  }

  function setAutoRotate(enabled: boolean): void {
    autoRotate = flatMode ? false : enabled;
    if (enabled) {
      if (rafId === null) {
        const tick = (): void => {
          screenRotate('Y', 0.35);
          applyOrientation(false);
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
    if (flatMode) {
      status.textContent = '2D board view — all six kingdoms';
      for (const [face, btn] of faceButtons) {
        btn.classList.toggle('is-active', activeFace === face);
        btn.classList.toggle('is-visible', true);
      }
      homeButton.classList.toggle('is-active', false);
      autoButton.classList.toggle('is-active', false);
      return;
    }
    const front = frontFaceId(orientation);
    const top = topFaceId(orientation);
    status.textContent = `Front: ${FACE_LABELS[front]} · Top: ${FACE_LABELS[top]}`;
    for (const [face, btn] of faceButtons) {
      btn.classList.toggle('is-active', activeFace === face);
      btn.classList.toggle(
        'is-visible',
        mat3Apply(orientation, CSS_FACE_NORMALS[face]).z > 0.15,
      );
    }
    homeButton.classList.toggle('is-active', activeFace === null);
    autoButton.classList.toggle('is-active', autoRotate);
    for (const [face, el] of faceElements) {
      el.classList.toggle('is-dominant', face === front);
      // Pieces lie flat on their kingdom (so their bottom stays parallel to the
      // board) and simply rotate with it. They lift a little off the surface as
      // the board tilts — a smooth slide — and fade out on away-facing faces.
      const nz = mat3Apply(orientation, CSS_FACE_NORMALS[face]).z;
      const rise = Math.max(0, 1 - nz) * 12;
      el.style.setProperty('--piece-rise', `${rise.toFixed(2)}px`);
      const opacity = Math.max(0, Math.min(1, (nz - 0.02) / 0.3));
      el.style.setProperty('--piece-opacity', String(opacity));
    }
  }

  // ---- slider buttons ----
  function bindSlider(btn: HTMLButtonElement, spec: SliderSpec): void {
    let active = false;
    let moved = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let pendingNudge: ReturnType<typeof setTimeout> | null = null;

    const clearPending = (): void => {
      if (pendingNudge !== null) {
        clearTimeout(pendingNudge);
        pendingNudge = null;
      }
    };

    btn.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      active = true;
      sliderActive = true;
      moved = 0;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      btn.classList.add('is-pressed');
      btn.setPointerCapture(event.pointerId);
      event.preventDefault();
    });

    btn.addEventListener('pointermove', (event) => {
      if (!active) return;
      const dx = event.clientX - lastPointerX;
      const dy = event.clientY - lastPointerY;
      lastPointerX = event.clientX;
      lastPointerY = event.clientY;
      const delta = spec.dragAxis === 'dx' ? dx : dy;
      if (delta !== 0) {
        clearPending();
        moved += Math.abs(delta);
        activeFace = null;
        screenRotate(spec.axis, spec.dragSign * delta * SLIDER_SENSITIVITY);
        applyOrientation(false);
      }
    });

    const finish = (event: PointerEvent): void => {
      if (!active) return;
      active = false;
      sliderActive = false;
      btn.classList.remove('is-pressed');
      if (moved < TAP_THRESHOLD) {
        if (pendingNudge !== null) {
          // Second tap within the window -> whole-face 90° turn.
          clearPending();
          screenRotate(spec.axis, spec.tapSign * TURN);
          applyOrientation(true);
        } else {
          // Defer the small nudge so a second tap can promote it to 90°.
          pendingNudge = setTimeout(() => {
            pendingNudge = null;
            screenRotate(spec.axis, spec.tapSign * NUDGE);
            applyOrientation(true);
          }, DOUBLE_TAP_MS);
        }
      }
      if (btn.hasPointerCapture(event.pointerId)) {
        btn.releasePointerCapture(event.pointerId);
      }
    };
    btn.addEventListener('pointerup', finish);
    btn.addEventListener('pointercancel', () => {
      active = false;
      sliderActive = false;
      clearPending();
      btn.classList.remove('is-pressed');
    });
  }

  // ---- board drag + Shift+mouse rotate ----
  function onPointerDown(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    scene.setPointerCapture(event.pointerId);
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    downEdgeTarget = null;
    if (activePointers.size === 2) {
      // Two fingers: pinch/twist, no drag/tap (and no green-arrow taps).
      dragging = false;
      downSquare = null;
      downEdgeTarget = null;
      multiTouchUntil = performance.now() + 500;
      const points = [...activePointers.values()];
      const first = points[0];
      const second = points[1];
      pinchStartDistance =
        first && second ? Math.hypot(first.x - second.x, first.y - second.y) : 0;
      pinchStartZoom = zoom;
      pinchLastAngle =
        first && second
          ? Math.atan2(second.y - first.y, second.x - first.x)
          : 0;
      event.preventDefault();
      return;
    }
    clearCornerActive();
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    downSquare = squareFromTarget(event.target);
    downEdgeTarget = edgeTargetFrom(event.target);
    downStartX = event.clientX;
    downStartY = event.clientY;
    activeFace = null;
    setAutoRotate(false);
    applyOrientation(false);
    event.preventDefault();
  }

  function onPointerMove(event: PointerEvent): void {
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    if (activePointers.size === 2 && pinchStartDistance > 0) {
      const points = [...activePointers.values()];
      const first = points[0];
      const second = points[1];
      if (first && second) {
        const distance = Math.hypot(first.x - second.x, first.y - second.y);
        zoom = Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, pinchStartZoom * (distance / pinchStartDistance)),
        );
        // Two-finger twist = roll the board around the viewing Z axis.
        const angle = Math.atan2(second.y - first.y, second.x - first.x);
        let delta = angle - pinchLastAngle;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        pinchLastAngle = angle;
        const deg = (delta * 180) / Math.PI;
        if (Math.abs(deg) > 0.15) {
          activeFace = null;
          setAutoRotate(false);
          screenRotate('Z', deg);
        }
        applyOrientation(false);
      }
      return;
    }
    if (dragging) {
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      activeFace = null;
      if (event.shiftKey) {
        // Shift + drag = roll the board in its own plane (Z axis).
        screenRotate('Z', dx * DRAG_SENSITIVITY);
      } else {
        screenRotate('X', dy * DRAG_SENSITIVITY);
        screenRotate('Y', dx * DRAG_SENSITIVITY);
      }
      applyOrientation(false);
      return;
    }

    if (sliderActive) {
      shiftLast = null;
      return;
    }

    if (!event.shiftKey) {
      shiftLast = null;
      return;
    }

    // Shift + mouse movement (no click) = roll the board on Z.
    if (shiftLast) {
      const dx = event.clientX - shiftLast.x;
      if (dx !== 0) {
        activeFace = null;
        setAutoRotate(false);
        screenRotate('Z', dx * SHIFT_SENSITIVITY);
        applyOrientation(false);
      }
    }
    shiftLast = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event: PointerEvent): void {
    activePointers.delete(event.pointerId);
    if (activePointers.size < 2) {
      pinchStartDistance = 0;
      pinchLastAngle = 0;
    }
    if (!dragging) {
      if (scene.hasPointerCapture(event.pointerId)) {
        scene.releasePointerCapture(event.pointerId);
      }
      return;
    }
    dragging = false;
    const moved = Math.hypot(event.clientX - downStartX, event.clientY - downStartY);
    const tapped = downSquare;
    const tappedEdge = downEdgeTarget;
    downSquare = null;
    downEdgeTarget = null;
    if (scene.hasPointerCapture(event.pointerId)) {
      scene.releasePointerCapture(event.pointerId);
    }
    applyOrientation(false);
    if (tappedEdge && moved < 6) {
      if (performance.now() >= multiTouchUntil && !viewChangeLocked()) {
        snapTo(tappedEdge);
      }
      return;
    }
    if (tapped && moved < 6) {
      options.onSquareTap?.(tapped);
    }
  }

  function onWheel(event: WheelEvent): void {
    event.preventDefault();
    zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * (1 - event.deltaY * 0.0015)));
    applyOrientation(false);
  }

  function onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')
    ) {
      return;
    }
    // Do not drive the cube while a menu / options overlay is open — unless
    // the options screen is in "play with the cube" preview mode.
    const menuRoot = document.querySelector<HTMLElement>('.menu');
    if (menuRoot !== null && !menuRoot.hidden && !menuRoot.classList.contains('is-preview')) {
      return;
    }
    const hotkey = CORNER_HOTKEYS[`${event.shiftKey ? 'shift+' : ''}${event.key.toLowerCase()}`];
    if (hotkey !== undefined) {
      setCornerViewByIndex(hotkey);
      event.preventDefault();
      return;
    }
    const combo = comboFromEvent(event);
    const action = combo === null ? undefined : keyMap[combo];
    if (action !== undefined) {
      runAction(action);
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape') {
      showHome();
      event.preventDefault();
      return;
    }
    const amount = event.shiftKey ? TURN : NUDGE;
    switch (event.key) {
      case 'ArrowUp':
        screenRotate('X', -amount);
        applyOrientation(true);
        event.preventDefault();
        break;
      case 'ArrowDown':
        screenRotate('X', amount);
        applyOrientation(true);
        event.preventDefault();
        break;
      case 'ArrowLeft':
        screenRotate('Y', -amount);
        applyOrientation(true);
        event.preventDefault();
        break;
      case 'ArrowRight':
        screenRotate('Y', amount);
        applyOrientation(true);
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
  const onWindowResize = (): void => {
    if (preferences.cornerLayout === 'free') applyCornerPositions();
    else layoutCornerButtons();
  };
  window.addEventListener('resize', onWindowResize);

  // Green edge arrows: always visible, one tap jumps to the kingdom beyond.
  for (const [face, el] of faceElements) {
    for (const strip of el.querySelectorAll<HTMLElement>('.edge-indicator')) {
      const edge = strip.dataset.edge;
      if (isEdgeKind(edge)) {
        bindEdgeNav(strip, face, edge);
      }
    }
  }

  applyOrientation(false);
  applyPreferences(preferences);

  return {
    hud,
    snapTo,
    resetView: showHome,
    setFlip,
    followMove,
    focusSquare,
    applyPreferences,
    highlightPlane,
    dispose: () => {
      setAutoRotate(false);
      scene.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      scene.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onWindowResize);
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

function makeDpadButton(variant: string, glyph: string, title: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `dpad-btn dpad-${variant}`;
  btn.textContent = glyph;
  btn.title = title;
  btn.setAttribute('aria-label', title);
  return btn;
}
