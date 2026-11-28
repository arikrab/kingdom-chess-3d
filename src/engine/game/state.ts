import { FACE_IDS } from '../types';
import type { FaceId } from '../types';
import type { GameState, Kingdom, TieBreakerMode } from './types';
import { GAME_STATE_VERSION } from './serialize';

/** All six kingdoms, each starting CONTESTED and ownerless. */
export function createBlankKingdoms(): Record<FaceId, Kingdom> {
  const kingdoms = {} as Record<FaceId, Kingdom>;
  for (const faceId of FACE_IDS) {
    kingdoms[faceId] = { faceId, state: 'CONTESTED', winner: null, movesMade: 0 };
  }
  return kingdoms;
}

/**
 * A layout-agnostic starting state: empty board, all kingdoms CONTESTED,
 * White to move, status SETUP. The real initial army layout is still being
 * defined (answers intentionally deferred while rules are adjusted).
 */
export function createBlankGameState(tieBreakerMode: TieBreakerMode = 'DRAW'): GameState {
  return {
    version: GAME_STATE_VERSION,
    activePlayer: 'white',
    turnCycleIndex: 0,
    board: {},
    kingdoms: createBlankKingdoms(),
    tieBreakerMode,
    capturedKings: [],
    cooldowns: [],
    moveHistory: [],
    winner: null,
    isDraw: false,
    status: 'SETUP',
  };
}
