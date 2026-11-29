import type { GameState } from './types';

export const GAME_STATE_VERSION = 2;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function serializeGameState(state: GameState): string {
  return JSON.stringify(state);
}

/**
 * Parse a serialized GameState. Only the schema version is validated here;
 * deeper validation belongs to the gameplay layer once the rules are final.
 */
export function deserializeGameState(json: string): GameState {
  const parsed: unknown = JSON.parse(json);
  if (!isRecord(parsed) || parsed['version'] !== GAME_STATE_VERSION) {
    throw new Error('Unsupported or invalid game state');
  }
  // Boundary cast: JSON cannot carry richer types than this shape.
  return parsed as unknown as GameState;
}
