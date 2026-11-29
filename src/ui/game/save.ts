import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { deserializeGameState, serializeGameState } from '../../engine';
import type { BotDifficulty, GameState, PlayerColor } from '../../engine';

export interface SavedGame {
  readonly version: 1;
  readonly state: GameState;
  readonly bot: { color: PlayerColor; difficulty: BotDifficulty } | null;
  readonly savedAt: number;
}

const STORAGE_KEY = 'kingdoms.save.v1';
const LEGACY_KEY = 'kingdoms.save.v1';
const DIFFICULTIES: readonly BotDifficulty[] = ['easy', 'medium', 'hard', 'extreme'];

function sanitizeBot(raw: unknown): SavedGame['bot'] {
  if (raw === null || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;
  const color = entry.color === 'white' || entry.color === 'black' ? entry.color : null;
  const difficulty =
    typeof entry.difficulty === 'string' &&
    (DIFFICULTIES as readonly string[]).includes(entry.difficulty)
      ? (entry.difficulty as BotDifficulty)
      : null;
  if (color === null || difficulty === null) return null;
  return { color, difficulty };
}

/** Read through Capacitor Preferences (durable in the native apps), with a
 *  one-time fallback to raw localStorage saves made before Capacitor existed. */
async function readRaw(): Promise<string | null> {
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (value !== null && value !== undefined && value !== '') return value;
  } catch {
    /* plugin unavailable — fall through */
  }
  try {
    return window.localStorage.getItem(LEGACY_KEY);
  } catch {
    return null;
  }
}

/** Persist the in-progress game (called after every move/undo/mode change). */
export async function saveGame(state: GameState, bot: SavedGame['bot']): Promise<void> {
  if (state.status !== 'PLAYING' || state.isDraw) {
    await clearSavedGame();
    return;
  }
  try {
    const payload = JSON.stringify({
      version: 1,
      stateJson: serializeGameState(state),
      bot,
      savedAt: Date.now(),
    });
    await Preferences.set({ key: STORAGE_KEY, value: payload });
    try {
      window.localStorage.removeItem(LEGACY_KEY);
    } catch {
      /* ignore */
    }
  } catch {
    /* quota/unavailable — resume just won't be offered */
  }
}

/** Load a valid, still-running saved game, or null. */
export async function loadSavedGame(): Promise<SavedGame | null> {
  try {
    const raw = await readRaw();
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.version !== 1 || typeof parsed.stateJson !== 'string') return null;
    const state = deserializeGameState(parsed.stateJson);
    if (state.status !== 'PLAYING' || state.isDraw) return null;
    return {
      version: 1,
      state,
      bot: sanitizeBot(parsed.bot),
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
    };
  } catch {
    return null;
  }
}

export async function hasSavedGame(): Promise<boolean> {
  return (await loadSavedGame()) !== null;
}

export async function clearSavedGame(): Promise<void> {
  try {
    await Preferences.remove({ key: STORAGE_KEY });
  } catch {
    /* ignore */
  }
  try {
    window.localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* ignore */
  }
}

/** True when running inside the iOS/Android Capacitor shell. */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}
