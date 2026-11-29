import { deserializeGameState, serializeGameState } from '../../engine';
import type { BotDifficulty, GameState, PlayerColor } from '../../engine';

export interface SavedGame {
  readonly version: 1;
  readonly state: GameState;
  readonly bot: { color: PlayerColor; difficulty: BotDifficulty } | null;
  readonly savedAt: number;
}

const STORAGE_KEY = 'kingdoms.save.v1';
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

/** Persist the in-progress game (called after every move/undo/mode change). */
export function saveGame(state: GameState, bot: SavedGame['bot']): void {
  if (state.status !== 'PLAYING' || state.isDraw) {
    clearSavedGame();
    return;
  }
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        stateJson: serializeGameState(state),
        bot,
        savedAt: Date.now(),
      }),
    );
  } catch {
    /* quota/unavailable — resume just won't be offered */
  }
}

/** Load a valid, still-running saved game, or null. */
export function loadSavedGame(): SavedGame | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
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

export function hasSavedGame(): boolean {
  return loadSavedGame() !== null;
}

export function clearSavedGame(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
