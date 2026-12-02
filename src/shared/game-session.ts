/**
 * Server-authoritative live game session: clocks + validated moves + endings.
 *
 * Pure and DOM-free (uses only the engine + protocol types), so it runs in the
 * Node server and is unit-testable without any network or database.
 *
 * The session is mutated in place by the server's room manager; the functions
 * return what happened so the transport can broadcast it.
 */

import {
  DEFAULT_CONFIG,
  agreeDraw,
  applyMove,
  createStandardSetup,
  generateMoves,
  getPiece,
  resign,
} from '../engine';
import type { GameConfig, GameState, Move, PlayerColor, Square } from '../engine';
import type { MoveInput, TimeControlId } from './protocol';
import { TIME_CONTROLS } from './protocol';

export type SessionStatus = 'playing' | 'finished';
export type SessionEndReason = 'king-capture' | 'resign' | 'draw' | 'timeout' | 'abandon';

export type MoveRejectReason =
  | 'game-over'
  | 'unknown-player'
  | 'not-your-turn'
  | 'no-piece'
  | 'illegal'
  | 'promotion-required'
  | 'promotion-invalid'
  | 'timeout';

export interface SessionEnd {
  readonly winner: PlayerColor | null;
  readonly reason: SessionEndReason;
}

export interface GameSession {
  readonly id: string;
  readonly whiteId: string;
  readonly blackId: string;
  readonly timeControl: TimeControlId;
  readonly incrementMs: number;
  readonly config: GameConfig;
  state: GameState;
  /** Remaining clock per side at `lastTickAt`. */
  whiteMs: number;
  blackMs: number;
  /** Epoch ms when the active player's clock started ticking. */
  lastTickAt: number;
  status: SessionStatus;
  endReason: SessionEndReason | null;
  endWinner: PlayerColor | null;
}

export interface MoveAttempt {
  readonly ok: boolean;
  readonly reason?: MoveRejectReason;
  readonly ended?: SessionEnd | null;
}

export interface CreateSessionOptions {
  readonly id: string;
  readonly whiteId: string;
  readonly blackId: string;
  readonly timeControl: TimeControlId;
  readonly now: number;
  readonly config?: GameConfig;
  /** Override the starting position (tests / custom games). */
  readonly state?: GameState;
}

export function createSession(options: CreateSessionOptions): GameSession {
  const timeControl = TIME_CONTROLS[options.timeControl];
  return {
    id: options.id,
    whiteId: options.whiteId,
    blackId: options.blackId,
    timeControl: options.timeControl,
    incrementMs: timeControl.incrementMs,
    config: options.config ?? DEFAULT_CONFIG,
    state: options.state ?? createStandardSetup(),
    whiteMs: timeControl.baseMs,
    blackMs: timeControl.baseMs,
    lastTickAt: options.now,
    status: 'playing',
    endReason: null,
    endWinner: null,
  };
}

function colorOf(session: GameSession, userId: string): PlayerColor | null {
  if (userId === session.whiteId) return 'white';
  if (userId === session.blackId) return 'black';
  return null;
}

function clockOf(session: GameSession, color: PlayerColor): number {
  return color === 'white' ? session.whiteMs : session.blackMs;
}

function setClock(session: GameSession, color: PlayerColor, ms: number): void {
  if (color === 'white') session.whiteMs = ms;
  else session.blackMs = ms;
}

/** Remaining time for `color` at `now` (frozen once the game finishes). */
export function remainingMs(session: GameSession, color: PlayerColor, now: number): number {
  const stored = clockOf(session, color);
  if (session.status !== 'playing' || color !== session.state.activePlayer) return stored;
  return Math.max(0, stored - (now - session.lastTickAt));
}

function finish(
  session: GameSession,
  reason: SessionEndReason,
  winner: PlayerColor | null,
  now: number,
): SessionEnd {
  // Freeze the active player's clock at its remaining value.
  const active = session.state.activePlayer;
  setClock(session, active, remainingMs(session, active, now));
  session.status = 'finished';
  session.endReason = reason;
  session.endWinner = winner;
  return { winner, reason };
}

/** Derive the end of an engine-driven game (king capture / 4-of-6 / tie-break draw). */
function engineEnd(session: GameSession, now: number): SessionEnd | null {
  if (session.state.status === 'WON') {
    return finish(session, 'king-capture', session.state.winner, now);
  }
  if (session.state.status === 'DRAW' || session.state.isDraw) {
    return finish(session, 'draw', null, now);
  }
  return null;
}

/** Expire the active player's clock if it ran out (call on a tick or before a move). */
export function tick(session: GameSession, now: number): SessionEnd | null {
  if (session.status !== 'playing') return null;
  const active = session.state.activePlayer;
  if (remainingMs(session, active, now) <= 0) {
    setClock(session, active, 0);
    session.state = resign(session.state, active);
    return finish(session, 'timeout', session.state.winner, now);
  }
  return null;
}

/** Resolve a wire `{from,to,promotion}` into the engine's full `Move`. */
function resolveMove(
  session: GameSession,
  input: MoveInput,
):
  | { readonly ok: true; readonly move: Move }
  | { readonly ok: false; readonly reason: MoveRejectReason } {
  if (getPiece(session.state.board, input.from) === undefined) {
    return { ok: false, reason: 'no-piece' };
  }
  const candidates = generateMoves(session.state, input.from, session.config);
  const matching = candidates.filter((m) => sameTarget(m.to, input.to));
  if (matching.length === 0) return { ok: false, reason: 'illegal' };
  if (input.promotion !== undefined) {
    const chosen = matching.find((m) => m.promotion === input.promotion);
    return chosen ? { ok: true, move: chosen } : { ok: false, reason: 'promotion-invalid' };
  }
  const plain = matching.find((m) => m.promotion === undefined);
  return plain ? { ok: true, move: plain } : { ok: false, reason: 'promotion-required' };
}

function sameTarget(a: Square, b: Square): boolean {
  return a.face === b.face && a.row === b.row && a.col === b.col;
}

/** Apply a move from a player with the clock deducted and increment added. */
export function attemptMove(
  session: GameSession,
  userId: string,
  input: MoveInput,
  now: number,
): MoveAttempt {
  if (session.status !== 'playing') return { ok: false, reason: 'game-over' };
  const color = colorOf(session, userId);
  if (color === null) return { ok: false, reason: 'unknown-player' };

  const timeout = tick(session, now);
  if (timeout) return { ok: false, reason: 'timeout', ended: timeout };

  if (color !== session.state.activePlayer) return { ok: false, reason: 'not-your-turn' };

  const resolved = resolveMove(session, input);
  if (!resolved.ok) return { ok: false, reason: resolved.reason };

  // Deduct elapsed time and add the increment for the player who just moved.
  const remaining = remainingMs(session, color, now);
  setClock(session, color, remaining + session.incrementMs);
  session.lastTickAt = now;

  session.state = applyMove(session.state, resolved.move, session.config).state;
  const ended = engineEnd(session, now);
  return { ok: true, ended };
}

export function resignPlayer(session: GameSession, userId: string, now: number): SessionEnd | null {
  if (session.status !== 'playing') return null;
  const color = colorOf(session, userId);
  if (color === null) return null;
  session.state = resign(session.state, color);
  return finish(session, 'resign', session.state.winner, now);
}

export function agreeDrawSession(session: GameSession, now: number): SessionEnd | null {
  if (session.status !== 'playing') return null;
  session.state = agreeDraw(session.state);
  return finish(session, 'draw', null, now);
}

/** Disconnect grace expired: the disconnected player forfeits. */
export function abandonPlayer(session: GameSession, userId: string, now: number): SessionEnd | null {
  if (session.status !== 'playing') return null;
  const color = colorOf(session, userId);
  if (color === null) return null;
  session.state = resign(session.state, color);
  return finish(session, 'abandon', session.state.winner, now);
}
