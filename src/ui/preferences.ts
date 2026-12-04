import { FACE_IDS } from '../engine';
import type { FaceId } from '../engine';

/** Everything the options screen can change; persisted in localStorage. */
export interface Preferences {
  /** Action id → keyboard combo (e.g. `a`, `shift+s`, `1`). Empty = unbound. */
  bindings: Record<string, string>;
  /** Multiplier for the green edge arrows (0.6–1.6). */
  arrowScale: number;
  /** Multiplier for the multi-kingdom view buttons (0.7–1.5). */
  cornerScale: number;
  /** Order of the six plane buttons. */
  planeOrder: FaceId[];
  /** Multi-kingdom button labels: short (`N·E·T`) or full (`North + East + Top`). */
  cornerLabels: 'short' | 'full';
  /** Whether the multi-kingdom buttons track the cube or sit where you drag them. */
  cornerLayout: 'cube' | 'free';
  /** Free-layout positions, as viewport fractions keyed by button index. */
  cornerPositions: Record<string, { x: number; y: number }>;
  /** Show the green edge arrows (on by default on desktop, off on touch). */
  showEdgeArrows: boolean;
  /** Show the tilt / rotate d-pad (on by default on desktop, off on touch). */
  showDpad: boolean;
  /** App orientation lock (phones). */
  orientation: 'auto' | 'portrait' | 'landscape';
  /** Board presentation: the 3D cube or the flat 2D net. */
  viewMode: '3d' | '2d';
  /**
   * Advanced: flip the board when playing Black so black pieces sit at the
   * bottom. Off by default (a 180° roll is disorienting); opt in via settings.
   */
  flipAsBlack: boolean;
  /** Stored schema version — used to migrate older defaults (not user-facing). */
  schemaVersion: number;
}

const STORAGE_KEY = 'kingdoms.preferences.v1';

export const CORNER_ACTIONS: readonly string[] = [
  'corner:0',
  'corner:1',
  'corner:2',
  'corner:3',
  'corner:4',
  'corner:5',
  'corner:6',
  'corner:7',
];

export const ACTION_LABELS: Readonly<Record<string, string>> = {
  'corner:0': 'Corner view N·E·T',
  'corner:1': 'Corner view E·S·T',
  'corner:2': 'Corner view S·W·T',
  'corner:3': 'Corner view W·N·T',
  'corner:4': 'Corner view N·E·B',
  'corner:5': 'Corner view E·S·B',
  'corner:6': 'Corner view S·W·B',
  'corner:7': 'Corner view W·N·B',
  'face:north': 'Snap to North',
  'face:east': 'Snap to East',
  'face:south': 'Snap to South',
  'face:west': 'Snap to West',
  'face:top': 'Snap to Top',
  'face:bottom': 'Snap to Bottom',
  home: 'Home (3D view)',
};

export const DEFAULT_BINDINGS: Readonly<Record<string, string>> = {
  'corner:0': 's',
  'corner:1': 'x',
  'corner:2': 'z',
  'corner:3': 'a',
  'corner:4': 'shift+s',
  'corner:5': 'shift+x',
  'corner:6': 'shift+z',
  'corner:7': 'shift+a',
  'face:north': '1',
  'face:east': '2',
  'face:south': '3',
  'face:west': '4',
  'face:top': '5',
  'face:bottom': '6',
  home: '0',
};

/** Default free-arrangement: two columns flanking the cube. */
export const DEFAULT_CORNER_POSITIONS: Readonly<Record<string, { x: number; y: number }>> = {
  '0': { x: 0.13, y: 0.3 },
  '1': { x: 0.13, y: 0.44 },
  '2': { x: 0.13, y: 0.58 },
  '3': { x: 0.13, y: 0.72 },
  '4': { x: 0.87, y: 0.3 },
  '5': { x: 0.87, y: 0.44 },
  '6': { x: 0.87, y: 0.58 },
  '7': { x: 0.87, y: 0.72 },
};

const COARSE_POINTER =
  typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false);

export const DEFAULT_PREFERENCES: Preferences = {
  bindings: { ...DEFAULT_BINDINGS },
  arrowScale: 1,
  cornerScale: 1,
  planeOrder: [...FACE_IDS],
  cornerLabels: 'short',
  cornerLayout: 'cube',
  cornerPositions: { ...DEFAULT_CORNER_POSITIONS },
  // Phones are cleaner without the arrows and tilt pad; both can be turned
  // back on in Rules & settings.
  showEdgeArrows: !COARSE_POINTER,
  showDpad: !COARSE_POINTER,
  orientation: 'auto',
  viewMode: '3d',
  flipAsBlack: false,
  schemaVersion: 2,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

/** Normalize a keydown into a stable combo string (`shift+a`), or null if unusable. */
export function comboFromEvent(event: KeyboardEvent): string | null {
  const key = event.key;
  if (key === 'Escape' || key === 'Tab' || key === 'CapsLock') return null;
  if (key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta') return null;
  if (event.ctrlKey && key.toLowerCase() === 'c') return null; // let copy work
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('ctrl');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey) parts.push('shift');
  parts.push(key.toLowerCase());
  return parts.join('+');
}

/** Human-readable label for a combo (`shift+s` → `Shift+S`). */
export function describeCombo(combo: string): string {
  if (!combo) return '—';
  return combo
    .split('+')
    .map((part) => {
      if (part === 'shift') return 'Shift';
      if (part === 'ctrl') return 'Ctrl';
      if (part === 'alt') return 'Alt';
      if (part === 'arrowup') return '↑';
      if (part === 'arrowdown') return '↓';
      if (part === 'arrowleft') return '←';
      if (part === 'arrowright') return '→';
      if (part === ' ') return 'Space';
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join('+');
}

export function sanitizePreferences(raw: unknown): Preferences {
  const source = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  // v1 shipped `flipAsBlack` defaulting to on; treat those older saves as off.
  const schemaVersion = typeof source.schemaVersion === 'number' ? source.schemaVersion : 1;
  const rawBindings = (source.bindings !== null && typeof source.bindings === 'object'
    ? source.bindings
    : {}) as Record<string, unknown>;
  const bindings: Record<string, string> = {};
  for (const [action, value] of Object.entries(DEFAULT_BINDINGS)) {
    const candidate = rawBindings[action];
    bindings[action] = typeof candidate === 'string' ? candidate : value;
  }
  const rawOrder = Array.isArray(source.planeOrder) ? source.planeOrder : [];
  const planeOrder = rawOrder.filter(
    (face): face is FaceId => typeof face === 'string' && (FACE_IDS as readonly string[]).includes(face),
  );
  for (const face of FACE_IDS) {
    if (!planeOrder.includes(face)) planeOrder.push(face);
  }
  const cornerPositions: Record<string, { x: number; y: number }> = {};
  const rawPositions = (source.cornerPositions !== null && typeof source.cornerPositions === 'object'
    ? source.cornerPositions
    : {}) as Record<string, unknown>;
  for (const [key, value] of Object.entries(DEFAULT_CORNER_POSITIONS)) {
    const entry = (rawPositions[key] !== null && typeof rawPositions[key] === 'object'
      ? rawPositions[key]
      : value) as Record<string, unknown>;
    cornerPositions[key] = {
      x: clampNumber(entry.x, 0.02, 0.98, value.x),
      y: clampNumber(entry.y, 0.02, 0.98, value.y),
    };
  }
  return {
    bindings,
    arrowScale: clampNumber(source.arrowScale, 0.6, 1.6, DEFAULT_PREFERENCES.arrowScale),
    cornerScale: clampNumber(source.cornerScale, 0.7, 1.5, DEFAULT_PREFERENCES.cornerScale),
    planeOrder,
    cornerLabels: source.cornerLabels === 'full' ? 'full' : 'short',
    cornerLayout: source.cornerLayout === 'free' ? 'free' : 'cube',
    cornerPositions,
    showEdgeArrows:
      typeof source.showEdgeArrows === 'boolean'
        ? source.showEdgeArrows
        : DEFAULT_PREFERENCES.showEdgeArrows,
    showDpad:
      typeof source.showDpad === 'boolean' ? source.showDpad : DEFAULT_PREFERENCES.showDpad,
    orientation:
      source.orientation === 'portrait' || source.orientation === 'landscape'
        ? source.orientation
        : 'auto',
    viewMode: source.viewMode === '2d' ? '2d' : '3d',
    flipAsBlack:
      schemaVersion >= 2 && typeof source.flipAsBlack === 'boolean'
        ? source.flipAsBlack
        : DEFAULT_PREFERENCES.flipAsBlack,
    schemaVersion: 2,
  };
}

export function loadPreferences(): Preferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return sanitizePreferences(DEFAULT_PREFERENCES);
    return sanitizePreferences(JSON.parse(raw));
  } catch {
    return sanitizePreferences(DEFAULT_PREFERENCES);
  }
}

export function savePreferences(preferences: Preferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    /* storage unavailable — preferences just won't persist */
  }
}

/** Map of combo → action for fast keydown lookup. */
export function bindingMap(preferences: Preferences): Record<string, string> {
  const map: Record<string, string> = {};
  for (const [action, combo] of Object.entries(preferences.bindings)) {
    if (combo !== '') map[combo] = action;
  }
  return map;
}

/** Options & key rebinding are desktop-only for now (phones get a simpler UI later). */
export function supportsOptionsUi(): boolean {
  try {
    return window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 820;
  } catch {
    return true;
  }
}
