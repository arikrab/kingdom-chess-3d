import type { CooldownEntry, GameState } from './types';

/** Put pieces on cooldown for `cycles` full turn cycles (2 plies each). */
export function addCooldown(
  state: GameState,
  pieceIds: readonly string[],
  cycles: number,
): GameState {
  const entries: CooldownEntry[] = pieceIds.map((pieceId) => ({ pieceId, remainingCycles: cycles }));
  return { ...state, cooldowns: [...state.cooldowns, ...entries] };
}

/**
 * Advance all cooldowns by one full turn cycle and drop expired entries.
 * Call this once per completed White+Black cycle (when turnCycleIndex advances).
 */
export function advanceCooldowns(state: GameState): GameState {
  const cooldowns = state.cooldowns
    .map((entry) => ({ ...entry, remainingCycles: entry.remainingCycles - 1 }))
    .filter((entry) => entry.remainingCycles > 0);
  return { ...state, cooldowns };
}

export function cooldownFor(state: GameState, pieceId: string): number {
  return state.cooldowns.find((entry) => entry.pieceId === pieceId)?.remainingCycles ?? 0;
}

export function isOnCooldown(state: GameState, pieceId: string): boolean {
  return cooldownFor(state, pieceId) > 0;
}
