import { DEFAULT_CONFIG } from '../engine';
import type { GameConfig, TieBreakerMode } from '../engine';

/** Player-facing rule settings; persisted in localStorage. */
export interface GameSettings {
  lockRuleEnabled: boolean;
  tieBreakerMode: TieBreakerMode;
  cooldownCycles: number;
  cooldownAppliesToPieces: boolean;
  knightEdgeUnlockBoardMoves: number;
  knightEdgeUnlockTotalPlies: number;
  sameSideEntryUntilUnlock: boolean;
  backwardCaptureLock: boolean;
}

const STORAGE_KEY = 'kingdoms.settings.v1';

const TIE_BREAKERS: readonly TieBreakerMode[] = [
  'DRAW',
  'SUDDEN_DEATH_FIRST_KING',
  'SUDDEN_DEATH_ALL_KINGS',
];

export const DEFAULT_SETTINGS: GameSettings = {
  // Off by default so cross-kingdom moves are available immediately (matches
  // the previous demo behaviour); the real rule is a toggle away.
  lockRuleEnabled: false,
  tieBreakerMode: DEFAULT_CONFIG.tieBreakerMode,
  cooldownCycles: DEFAULT_CONFIG.cooldownCycles,
  cooldownAppliesToPieces: DEFAULT_CONFIG.cooldownAppliesToPieces,
  knightEdgeUnlockBoardMoves: DEFAULT_CONFIG.knightEdgeUnlockBoardMoves,
  knightEdgeUnlockTotalPlies: DEFAULT_CONFIG.knightEdgeUnlockTotalPlies,
  sameSideEntryUntilUnlock: DEFAULT_CONFIG.sameSideEntryUntilUnlock,
  backwardCaptureLock: DEFAULT_CONFIG.backwardCaptureLock,
};

function int(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Coerce untrusted (stored/edited) settings into a valid GameSettings. */
export function sanitizeSettings(raw: unknown): GameSettings {
  const source = (raw !== null && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const mode = TIE_BREAKERS.includes(source.tieBreakerMode as TieBreakerMode)
    ? (source.tieBreakerMode as TieBreakerMode)
    : DEFAULT_SETTINGS.tieBreakerMode;
  return {
    lockRuleEnabled: bool(source.lockRuleEnabled, DEFAULT_SETTINGS.lockRuleEnabled),
    tieBreakerMode: mode,
    cooldownCycles: int(source.cooldownCycles, 0, 20, DEFAULT_SETTINGS.cooldownCycles),
    cooldownAppliesToPieces: bool(
      source.cooldownAppliesToPieces,
      DEFAULT_SETTINGS.cooldownAppliesToPieces,
    ),
    knightEdgeUnlockBoardMoves: int(
      source.knightEdgeUnlockBoardMoves,
      0,
      100,
      DEFAULT_SETTINGS.knightEdgeUnlockBoardMoves,
    ),
    knightEdgeUnlockTotalPlies: int(
      source.knightEdgeUnlockTotalPlies,
      0,
      400,
      DEFAULT_SETTINGS.knightEdgeUnlockTotalPlies,
    ),
    sameSideEntryUntilUnlock: bool(
      source.sameSideEntryUntilUnlock,
      DEFAULT_SETTINGS.sameSideEntryUntilUnlock,
    ),
    backwardCaptureLock: bool(source.backwardCaptureLock, DEFAULT_SETTINGS.backwardCaptureLock),
  };
}

export function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return DEFAULT_SETTINGS;
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable (private mode) — settings just won't persist */
  }
}

/** Build the engine GameConfig from the player-facing settings. */
export function buildConfig(settings: GameSettings): GameConfig {
  return { ...DEFAULT_CONFIG, ...settings };
}
