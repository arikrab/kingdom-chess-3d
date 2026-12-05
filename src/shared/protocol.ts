/**
 * Shared client/server protocol for online play.
 *
 * Types and constants only — no runtime dependencies and no DOM, so the same
 * file is used by the app (client) and the Node server.
 */

import type { FaceId, GameState, PlayerColor, Square } from '../engine';

export const PROTOCOL_VERSION = 1 as const;

/** Socket.IO event names (single source of truth for both sides). */
export const EVENTS = {
  auth: 'auth',
  authOk: 'auth.ok',
  authError: 'auth.error',
  queueJoin: 'queue.join',
  queueLeave: 'queue.leave',
  queueStatus: 'queue.status',
  matchFound: 'match.found',
  gameState: 'game.state',
  gameMove: 'game.move',
  gameClock: 'game.clock',
  gameResign: 'game.resign',
  gameDrawOffer: 'game.draw.offer',
  gameDrawAccept: 'game.draw.accept',
  gameDrawDecline: 'game.draw.decline',
  gameOver: 'game.over',
  gameError: 'game.error',
  spectateJoin: 'spectate.join',
  spectateLeave: 'spectate.leave',
  presence: 'presence',
} as const;

export type ProtocolEvent = (typeof EVENTS)[keyof typeof EVENTS];

// ---------------------------------------------------------------------------
// Players & ratings
// ---------------------------------------------------------------------------

export interface PublicPlayer {
  readonly userId: string;
  readonly username: string;
  readonly elo: number;
  readonly guest: boolean;
}

// ---------------------------------------------------------------------------
// Time controls
// ---------------------------------------------------------------------------

export type TimeControlId = 'blitz-5' | 'rapid-10' | 'rapid-15-10';

export interface TimeControl {
  readonly id: TimeControlId;
  readonly label: string;
  readonly baseMs: number;
  readonly incrementMs: number;
}

export const TIME_CONTROLS: Readonly<Record<TimeControlId, TimeControl>> = {
  'blitz-5': { id: 'blitz-5', label: 'Blitz 5+0', baseMs: 5 * 60_000, incrementMs: 0 },
  'rapid-10': { id: 'rapid-10', label: 'Rapid 10+0', baseMs: 10 * 60_000, incrementMs: 0 },
  'rapid-15-10': {
    id: 'rapid-15-10',
    label: 'Rapid 15+10',
    baseMs: 15 * 60_000,
    incrementMs: 10_000,
  },
};

// ---------------------------------------------------------------------------
// Moves & game flow
// ---------------------------------------------------------------------------

export type PromotionChoice = 'queen' | 'rook' | 'bishop' | 'knight';

export interface MoveInput {
  readonly from: Square;
  readonly to: Square;
  readonly promotion?: PromotionChoice;
}

export type GameEndReason = 'king-capture' | 'resign' | 'draw' | 'timeout' | 'abandon';

export interface AuthPayload {
  readonly token: string;
}

export interface AuthOkPayload {
  readonly player: PublicPlayer;
}

export interface QueueJoinPayload {
  readonly timeControl: TimeControlId;
}

/** Server → client: current queue state (position, current Elo band). */
export interface QueueStatusPayload {
  readonly searching: boolean;
  readonly queuedAt?: number;
  readonly band: number;
  readonly timeControl: TimeControlId;
}

export interface MatchFoundPayload {
  readonly gameId: string;
  readonly color: PlayerColor;
  readonly opponent: PublicPlayer;
  readonly timeControl: TimeControlId;
  readonly white: PublicPlayer;
  readonly black: PublicPlayer;
}

/** Server → client: the authoritative position after a move. */
export interface GameStatePayload {
  readonly gameId: string;
  /** `serializeGameState(state)` — compact and version-checked. */
  readonly stateJson: string;
  readonly lastMove?: MoveInput;
}

export interface GameMovePayload {
  readonly gameId: string;
  readonly move: MoveInput;
}

/** Server → client: clocks in milliseconds, at the `ply` shown. */
export interface GameClockPayload {
  readonly gameId: string;
  readonly ply: number;
  readonly whiteMs: number;
  readonly blackMs: number;
}

export interface GameOverPayload {
  readonly gameId: string;
  readonly winner: PlayerColor | null;
  readonly reason: GameEndReason;
  /** Final authoritative position (`serializeGameState`). */
  readonly stateJson?: string;
  readonly whiteUsername?: string;
  readonly blackUsername?: string;
  readonly whiteElo?: number;
  readonly blackElo?: number;
  readonly whiteDelta?: number;
  readonly blackDelta?: number;
}

export interface SpectateJoinPayload {
  readonly gameId: string;
}

export interface PresencePayload {
  readonly userId: string;
  readonly status: 'online' | 'offline' | 'in-game';
  readonly gameId?: string;
}

/** Re-export the engine's state type for convenience where the raw state is used. */
export type { GameState, FaceId, PlayerColor, Square };
