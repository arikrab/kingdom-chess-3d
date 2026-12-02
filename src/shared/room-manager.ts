/**
 * In-memory game-room registry for the multiplayer server.
 *
 * Rooms own a `GameSession` (authoritative position + clocks), their
 * spectators, pending draw offers and disconnect-grace deadlines. All time is
 * injected (`now`) so the logic is deterministic and unit-testable; the socket
 * layer only translates events into these calls.
 */

import {
  abandonPlayer,
  agreeDrawSession,
  attemptMove,
  createSession,
  resignPlayer,
  tick,
} from './game-session';
import type {
  GameSession,
  MoveAttempt,
  MoveRejectReason,
  SessionEnd,
  SessionEndReason,
} from './game-session';
import type { GameState, PlayerColor } from '../engine';
import type { MoveInput, TimeControlId } from './protocol';

/** How long a disconnected player has to reconnect before forfeiting. */
export const DEFAULT_DISCONNECT_GRACE_MS = 60_000;

export interface Room {
  readonly id: string;
  readonly session: GameSession;
  /** Socket ids watching the game. */
  readonly spectators: Set<string>;
  /** Colour that currently has an unanswered draw offer. */
  drawOffer: PlayerColor | null;
  /** Epoch ms by which each side must reconnect, or null when connected. */
  readonly disconnectDeadlines: Record<PlayerColor, number | null>;
}

export interface CreateRoomOptions {
  readonly id: string;
  readonly whiteId: string;
  readonly blackId: string;
  readonly timeControl: TimeControlId;
  readonly now: number;
}

export type RoomError = MoveRejectReason | 'unknown-room';

export interface RoomUpdate {
  readonly room: Room | null;
  /** Set when this call finished the game. */
  readonly ended: SessionEnd | null;
  /** Set when the action was rejected. */
  readonly error?: RoomError;
}

export type DrawRejectReason = 'unknown-room' | 'game-over' | 'unknown-player' | 'no-offer' | 'own-offer';

export interface DrawResult {
  readonly ok: boolean;
  readonly reason?: DrawRejectReason;
  readonly ended?: SessionEnd | null;
}

function colorOf(room: Room, userId: string): PlayerColor | null {
  if (userId === room.session.whiteId) return 'white';
  if (userId === room.session.blackId) return 'black';
  return null;
}

function idOf(room: Room, color: PlayerColor): string {
  return color === 'white' ? room.session.whiteId : room.session.blackId;
}

export class RoomManager {
  readonly disconnectGraceMs: number;

  private readonly rooms = new Map<string, Room>();

  constructor(options: { readonly disconnectGraceMs?: number } = {}) {
    this.disconnectGraceMs = options.disconnectGraceMs ?? DEFAULT_DISCONNECT_GRACE_MS;
  }

  createRoom(options: CreateRoomOptions): Room {
    const room: Room = {
      id: options.id,
      session: createSession({
        id: options.id,
        whiteId: options.whiteId,
        blackId: options.blackId,
        timeControl: options.timeControl,
        now: options.now,
      }),
      spectators: new Set(),
      drawOffer: null,
      disconnectDeadlines: { white: null, black: null },
    };
    this.rooms.set(room.id, room);
    return room;
  }

  get(roomId: string): Room | undefined {
    return this.rooms.get(roomId);
  }

  /** The live room a user is currently playing in, if any. */
  roomForUser(userId: string): Room | undefined {
    for (const room of this.rooms.values()) {
      if (room.session.whiteId === userId || room.session.blackId === userId) return room;
    }
    return undefined;
  }

  allRooms(): readonly Room[] {
    return [...this.rooms.values()];
  }

  /** Current authoritative state (spectate snapshots / reconnects). */
  stateOf(roomId: string): GameState | null {
    return this.rooms.get(roomId)?.session.state ?? null;
  }

  joinSpectator(roomId: string, socketId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room || room.session.status !== 'playing') return false;
    room.spectators.add(socketId);
    return true;
  }

  leaveSpectator(roomId: string, socketId: string): void {
    this.rooms.get(roomId)?.spectators.delete(socketId);
  }

  /** Apply a validated move from a player. */
  move(roomId: string, userId: string, input: MoveInput, now: number): RoomUpdate {
    const room = this.rooms.get(roomId);
    if (!room) return { room: null, ended: null, error: 'unknown-room' };
    const attempt: MoveAttempt = attemptMove(room.session, userId, input, now);
    if (attempt.ended) this.onFinished(room);
    return {
      room,
      ended: attempt.ended ?? null,
      ...(attempt.ok ? {} : { error: attempt.reason }),
    };
  }

  resign(roomId: string, userId: string, now: number): RoomUpdate {
    const room = this.rooms.get(roomId);
    if (!room) return { room: null, ended: null, error: 'unknown-room' };
    const ended = resignPlayer(room.session, userId, now);
    if (ended) this.onFinished(room);
    return { room, ended };
  }

  /** Withdraw from the game (disconnect grace expired / explicit leave). */
  abandon(roomId: string, userId: string, now: number): RoomUpdate {
    const room = this.rooms.get(roomId);
    if (!room) return { room: null, ended: null, error: 'unknown-room' };
    const ended = abandonPlayer(room.session, userId, now);
    if (ended) this.onFinished(room);
    return { room, ended };
  }

  offerDraw(roomId: string, userId: string): DrawResult {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, reason: 'unknown-room' };
    if (room.session.status !== 'playing') return { ok: false, reason: 'game-over' };
    const color = colorOf(room, userId);
    if (color === null) return { ok: false, reason: 'unknown-player' };
    if (room.drawOffer === color) return { ok: false, reason: 'own-offer' };
    room.drawOffer = color;
    return { ok: true };
  }

  acceptDraw(roomId: string, userId: string, now: number): DrawResult {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, reason: 'unknown-room' };
    if (room.session.status !== 'playing') return { ok: false, reason: 'game-over' };
    const color = colorOf(room, userId);
    if (color === null) return { ok: false, reason: 'unknown-player' };
    if (room.drawOffer === null) return { ok: false, reason: 'no-offer' };
    if (room.drawOffer === color) return { ok: false, reason: 'own-offer' };
    room.drawOffer = null;
    const ended = agreeDrawSession(room.session, now);
    if (ended) this.onFinished(room);
    return { ok: true, ended };
  }

  declineDraw(roomId: string, userId: string): DrawResult {
    const room = this.rooms.get(roomId);
    if (!room) return { ok: false, reason: 'unknown-room' };
    if (room.session.status !== 'playing') return { ok: false, reason: 'game-over' };
    const color = colorOf(room, userId);
    if (color === null) return { ok: false, reason: 'unknown-player' };
    if (room.drawOffer === color) return { ok: false, reason: 'own-offer' };
    room.drawOffer = null;
    return { ok: true };
  }

  /** A player's socket dropped: start their reconnect grace window. */
  markDisconnected(roomId: string, userId: string, now: number): void {
    const room = this.rooms.get(roomId);
    if (!room || room.session.status !== 'playing') return;
    const color = colorOf(room, userId);
    if (color !== null) room.disconnectDeadlines[color] = now + this.disconnectGraceMs;
  }

  /** A player reconnected before the grace window elapsed. */
  markReconnected(roomId: string, userId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const color = colorOf(room, userId);
    if (color !== null) room.disconnectDeadlines[color] = null;
  }

  /**
   * Periodic driver: flags falling clocks and expired disconnect windows.
   * Returns the rooms that finished during this tick.
   */
  tick(now: number): readonly { room: Room; ended: SessionEnd }[] {
    const finished: { room: Room; ended: SessionEnd }[] = [];
    for (const room of this.rooms.values()) {
      if (room.session.status !== 'playing') continue;

      let disconnected: SessionEnd | null = null;
      for (const color of ['white', 'black'] as const) {
        const deadline = room.disconnectDeadlines[color];
        if (deadline !== null && now >= deadline) {
          room.disconnectDeadlines[color] = null;
          disconnected = abandonPlayer(room.session, idOf(room, color), now);
          if (disconnected) {
            this.onFinished(room);
            finished.push({ room, ended: disconnected });
          }
          break;
        }
      }
      if (room.session.status !== 'playing') continue;

      const ended = tick(room.session, now);
      if (ended) {
        this.onFinished(room);
        finished.push({ room, ended });
      }
    }
    return finished;
  }

  /** Remove a finished/abandoned room once results are persisted/broadcast. */
  remove(roomId: string): void {
    this.rooms.delete(roomId);
  }

  private onFinished(room: Room): void {
    room.session.status = 'finished';
    room.drawOffer = null;
    room.disconnectDeadlines.white = null;
    room.disconnectDeadlines.black = null;
  }
}

export type { SessionEnd, SessionEndReason };
