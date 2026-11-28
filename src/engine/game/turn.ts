import type { GameState, PlayerColor } from './types';

export function otherPlayer(player: PlayerColor): PlayerColor {
  return player === 'white' ? 'black' : 'white';
}

/**
 * Call AFTER the active player has made their move. Advances to the other
 * player and, when Black has just moved, closes a White+Black turn cycle
 * (1 Turn Cycle = 2 plies).
 */
export function advanceTurn(state: GameState): GameState {
  const cycleComplete = state.activePlayer === 'black';
  return {
    ...state,
    activePlayer: otherPlayer(state.activePlayer),
    turnCycleIndex: state.turnCycleIndex + (cycleComplete ? 1 : 0),
  };
}
