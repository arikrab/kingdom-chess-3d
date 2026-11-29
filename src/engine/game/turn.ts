import { advanceCooldowns } from './cooldown';
import type { GameState, PlayerColor } from './types';

export function otherPlayer(player: PlayerColor): PlayerColor {
  return player === 'white' ? 'black' : 'white';
}

/**
 * Call AFTER the active player has made their move. Advances to the other
 * player and, when Black has just moved, closes a White+Black turn cycle
 * (1 Turn Cycle = 2 plies) — at which point every cooldown ticks down one.
 */
export function advanceTurn(state: GameState): GameState {
  const cycleComplete = state.activePlayer === 'black';
  const next: GameState = {
    ...state,
    activePlayer: otherPlayer(state.activePlayer),
    turnCycleIndex: state.turnCycleIndex + (cycleComplete ? 1 : 0),
  };
  return cycleComplete ? advanceCooldowns(next) : next;
}
