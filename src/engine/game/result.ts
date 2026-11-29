import { otherPlayer } from './turn';
import type { GameState, PlayerColor } from './types';

/**
 * `player` resigns: the opponent wins immediately. A finished game is left
 * untouched so a late resign cannot overwrite a result.
 */
export function resign(state: GameState, player: PlayerColor): GameState {
  if (state.status !== 'PLAYING' || state.winner !== null) return state;
  return { ...state, status: 'WON', winner: otherPlayer(player), isDraw: false };
}

/** The two players agree to a draw (2-player games only). */
export function agreeDraw(state: GameState): GameState {
  if (state.status !== 'PLAYING' || state.winner !== null) return state;
  return { ...state, status: 'DRAW', winner: null, isDraw: true };
}
