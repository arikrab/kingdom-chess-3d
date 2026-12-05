/**
 * Socket.IO transport: auth handshake, matchmaking queue, live game rooms,
 * spectators and presence. All authoritative decisions go through the room
 * manager; this file only translates events ↔ domain calls.
 */

import { randomUUID } from 'node:crypto';
import type { Server as SocketServer, Socket } from 'socket.io';
import { serializeGameState } from '../../src/engine';
import { remainingMs } from '../../src/shared/game-session';
import type { SessionEnd } from '../../src/shared/game-session';
import { DEFAULT_MATCHMAKING, findMatch } from '../../src/shared/matchmaking';
import type { QueueEntry } from '../../src/shared/matchmaking';
import { EVENTS } from '../../src/shared/protocol';
import type {
  AuthPayload,
  GameClockPayload,
  GameMovePayload,
  GameStatePayload,
  MatchFoundPayload,
  MoveInput,
  PublicPlayer,
  QueueJoinPayload,
  QueueStatusPayload,
  SpectateJoinPayload,
  TimeControlId,
} from '../../src/shared/protocol';
import type { Room, RoomManager } from '../../src/shared/room-manager';
import type { GuestAuth } from './auth';

export interface SocketDeps {
  readonly io: SocketServer;
  readonly rooms: RoomManager;
  readonly auth: GuestAuth;
  readonly profiles: Map<string, PublicPlayer>;
  readonly matchIntervalMs: number;
  readonly tickIntervalMs: number;
}

export interface SocketHandle {
  dispose(): void;
  onlineCount(): number;
  queueSize(): number;
}

interface Queued {
  readonly entry: QueueEntry;
  readonly timeControl: TimeControlId;
}

const roomChannel = (gameId: string): string => `game:${gameId}`;

export function attachSockets(deps: SocketDeps): SocketHandle {
  /** socket.id → authenticated user id */
  const socketUser = new Map<string, string>();
  /** user id → live socket ids */
  const online = new Map<string, Set<string>>();
  /** user id → queue entry */
  const queue = new Map<string, Queued>();

  function profileOf(userId: string): PublicPlayer | undefined {
    return deps.profiles.get(userId);
  }

  function socketsOf(userId: string): Socket[] {
    const result: Socket[] = [];
    for (const sid of online.get(userId) ?? []) {
      const socket = deps.io.sockets.sockets.get(sid);
      if (socket) result.push(socket);
    }
    return result;
  }

  function emitMatch(room: Room, userId: string, color: 'white' | 'black'): void {
    const white = profileOf(room.session.whiteId);
    const black = profileOf(room.session.blackId);
    if (!white || !black) return;
    for (const socket of socketsOf(userId)) {
      socket.join(roomChannel(room.id));
      const payload: MatchFoundPayload = {
        gameId: room.id,
        color,
        opponent: color === 'white' ? black : white,
        timeControl: room.session.timeControl,
        white,
        black,
      };
      socket.emit(EVENTS.matchFound, payload);
    }
  }

  function broadcastState(room: Room, lastMove?: MoveInput): void {
    const stateJson = serializeGameState(room.session.state);
    const statePayload: GameStatePayload = lastMove
      ? { gameId: room.id, stateJson, lastMove }
      : { gameId: room.id, stateJson };
    const clock: GameClockPayload = {
      gameId: room.id,
      ply: room.session.state.moveHistory.length,
      whiteMs: remainingMs(room.session, 'white', Date.now()),
      blackMs: remainingMs(room.session, 'black', Date.now()),
    };
    deps.io.to(roomChannel(room.id)).emit(EVENTS.gameState, statePayload);
    deps.io.to(roomChannel(room.id)).emit(EVENTS.gameClock, clock);
  }

  function broadcastOver(room: Room, ended: SessionEnd): void {
    const whiteElo = profileOf(room.session.whiteId)?.elo;
    const blackElo = profileOf(room.session.blackId)?.elo;
    deps.io.to(roomChannel(room.id)).emit(EVENTS.gameOver, {
      gameId: room.id,
      winner: ended.winner,
      reason: ended.reason,
      stateJson: serializeGameState(room.session.state),
      ...(whiteElo !== undefined ? { whiteElo } : {}),
      ...(blackElo !== undefined ? { blackElo } : {}),
    });
  }

  function handleMove(socket: Socket, payload: GameMovePayload): void {
    const userId = socketUser.get(socket.id);
    if (!userId) return;
    const update = deps.rooms.move(payload.gameId, userId, payload.move, Date.now());
    if (update.error) {
      socket.emit(EVENTS.gameError, { gameId: payload.gameId, reason: update.error });
      return;
    }
    if (!update.room) return;
    broadcastState(update.room, payload.move);
    if (update.ended) broadcastOver(update.room, update.ended);
  }

  function handleEnding(socket: Socket, gameId: string, action: (userId: string) => SessionEnd | null): void {
    const userId = socketUser.get(socket.id);
    if (!userId) return;
    const ended = action(userId);
    const room = deps.rooms.get(gameId);
    if (ended && room) broadcastOver(room, ended);
  }

  deps.io.on('connection', (socket) => {
    socket.on(EVENTS.auth, (payload: AuthPayload) => {
      const userId = deps.auth.verify(payload.token);
      if (userId === null) {
        socket.emit(EVENTS.authError, { reason: 'bad-token' });
        return;
      }
      if (!deps.profiles.has(userId)) {
        deps.profiles.set(userId, {
          userId,
          username: `Guest-${userId.slice(-4)}`,
          elo: 800,
          guest: true,
        });
      }
      socketUser.set(socket.id, userId);
      const set = online.get(userId) ?? new Set<string>();
      set.add(socket.id);
      online.set(userId, set);
      const player = profileOf(userId);
      if (player) socket.emit(EVENTS.authOk, { player });
      deps.io.emit(EVENTS.presence, { userId, status: 'online' });

      const room = deps.rooms.roomForUser(userId);
      if (room) {
        deps.rooms.markReconnected(room.id, userId);
        socket.join(roomChannel(room.id));
        broadcastState(room);
      }
      socket.emit(EVENTS.presence, { userId, status: 'online' });
    });

    socket.on(EVENTS.queueJoin, (payload: QueueJoinPayload) => {
      const userId = socketUser.get(socket.id);
      if (!userId) return;
      const now = Date.now();
      if (deps.rooms.roomForUser(userId)) {
        socket.emit(EVENTS.queueStatus, {
          searching: false,
          band: 0,
          timeControl: payload.timeControl,
        } satisfies QueueStatusPayload);
        return;
      }
      queue.set(userId, {
        entry: { userId, elo: profileOf(userId)?.elo ?? 800, joinedAt: now },
        timeControl: payload.timeControl,
      });
      socket.emit(EVENTS.queueStatus, {
        searching: true,
        queuedAt: now,
        band: DEFAULT_MATCHMAKING.initialBand,
        timeControl: payload.timeControl,
      } satisfies QueueStatusPayload);
    });

    socket.on(EVENTS.queueLeave, () => {
      const userId = socketUser.get(socket.id);
      if (!userId) return;
      const queued = queue.get(userId);
      queue.delete(userId);
      socket.emit(EVENTS.queueStatus, {
        searching: false,
        band: 0,
        timeControl: queued?.timeControl ?? 'blitz-5',
      } satisfies QueueStatusPayload);
    });

    socket.on(EVENTS.gameMove, (payload: GameMovePayload) => handleMove(socket, payload));

    socket.on(EVENTS.gameResign, (payload: { gameId: string }) => {
      handleEnding(socket, payload.gameId, (userId) => deps.rooms.resign(payload.gameId, userId, Date.now()).ended);
    });

    socket.on(EVENTS.gameDrawOffer, (payload: { gameId: string }) => {
      if (!socketUser.has(socket.id)) return;
      const userId = socketUser.get(socket.id);
      if (!userId) return;
      const result = deps.rooms.offerDraw(payload.gameId, userId);
      if (result.ok) {
        deps.io.to(roomChannel(payload.gameId)).emit(EVENTS.gameDrawOffer, {
          gameId: payload.gameId,
          from: userId,
        });
      }
    });

    socket.on(EVENTS.gameDrawAccept, (payload: { gameId: string }) => {
      handleEnding(socket, payload.gameId, (userId) =>
        deps.rooms.acceptDraw(payload.gameId, userId, Date.now()).ended ?? null,
      );
    });

    socket.on(EVENTS.gameDrawDecline, (payload: { gameId: string }) => {
      const userId = socketUser.get(socket.id);
      if (!userId) return;
      const result = deps.rooms.declineDraw(payload.gameId, userId);
      if (result.ok) {
        deps.io.to(roomChannel(payload.gameId)).emit(EVENTS.gameDrawDecline, {
          gameId: payload.gameId,
        });
      }
    });

    socket.on(EVENTS.spectateJoin, (payload: SpectateJoinPayload) => {
      if (!deps.rooms.joinSpectator(payload.gameId, socket.id)) return;
      socket.join(roomChannel(payload.gameId));
      const state = deps.rooms.stateOf(payload.gameId);
      if (state) {
        socket.emit(EVENTS.gameState, {
          gameId: payload.gameId,
          stateJson: serializeGameState(state),
        } satisfies GameStatePayload);
      }
    });

    socket.on(EVENTS.spectateLeave, (payload: SpectateJoinPayload) => {
      deps.rooms.leaveSpectator(payload.gameId, socket.id);
      socket.leave(roomChannel(payload.gameId));
    });

    socket.on('disconnect', () => {
      const userId = socketUser.get(socket.id);
      socketUser.delete(socket.id);
      if (!userId) return;
      queue.delete(userId);
      const set = online.get(userId);
      set?.delete(socket.id);
      if (set && set.size > 0) return;
      online.delete(userId);
      deps.io.emit(EVENTS.presence, { userId, status: 'offline' });
      const room = deps.rooms.roomForUser(userId);
      if (room) deps.rooms.markDisconnected(room.id, userId, Date.now());
    });
  });

  function pollMatches(): void {
    const now = Date.now();
    const groups = new Map<TimeControlId, QueueEntry[]>();
    for (const queued of queue.values()) {
      const list = groups.get(queued.timeControl) ?? [];
      list.push(queued.entry);
      groups.set(queued.timeControl, list);
    }
    for (const [timeControl, entries] of groups) {
      const match = findMatch(entries, now);
      if (!match) continue;
      const white = profileOf(match.first.userId);
      const black = profileOf(match.second.userId);
      if (!white || !black) continue;
      queue.delete(match.first.userId);
      queue.delete(match.second.userId);
      const room = deps.rooms.createRoom({
        id: `g-${randomUUID().slice(0, 8)}`,
        whiteId: match.first.userId,
        blackId: match.second.userId,
        timeControl,
        now,
      });
      emitMatch(room, match.first.userId, 'white');
      emitMatch(room, match.second.userId, 'black');
      broadcastState(room);
    }
  }

  function pollTicks(): void {
    const now = Date.now();
    for (const { room, ended } of deps.rooms.tick(now)) {
      broadcastOver(room, ended);
    }
    // Keep the clocks live for every running game.
    for (const room of deps.rooms.allRooms()) {
      if (room.session.status !== 'playing') continue;
      const clock: GameClockPayload = {
        gameId: room.id,
        ply: room.session.state.moveHistory.length,
        whiteMs: remainingMs(room.session, 'white', now),
        blackMs: remainingMs(room.session, 'black', now),
      };
      deps.io.to(roomChannel(room.id)).emit(EVENTS.gameClock, clock);
    }
  }

  const matchTimer = setInterval(pollMatches, deps.matchIntervalMs);
  const tickTimer = setInterval(pollTicks, deps.tickIntervalMs);

  return {
    dispose(): void {
      clearInterval(matchTimer);
      clearInterval(tickTimer);
    },
    onlineCount(): number {
      return online.size;
    },
    queueSize(): number {
      return queue.size;
    },
  };
}
