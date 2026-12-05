/**
 * Client transport for online play: guest auth, matchmaking queue, game room
 * events. The board itself is driven by the server's authoritative states.
 */

import { io, type Socket } from 'socket.io-client';
import { deserializeGameState } from '../../engine';
import type { GameState } from '../../engine';
import { EVENTS } from '../../shared/protocol';
import type {
  AuthOkPayload,
  AuthPayload,
  GameClockPayload,
  GameOverPayload,
  GameStatePayload,
  MatchFoundPayload,
  MoveInput,
  PublicPlayer,
  QueueStatusPayload,
  TimeControlId,
} from '../../shared/protocol';

export type OnlinePlayer = PublicPlayer;

export interface OnlineClientOptions {
  readonly serverUrl: string;
  readonly onAuth?: (player: OnlinePlayer) => void;
  readonly onQueue?: (status: QueueStatusPayload) => void;
  readonly onMatch?: (match: MatchFoundPayload) => void;
  readonly onState?: (state: GameState, lastMove: MoveInput | undefined) => void;
  readonly onClock?: (clock: GameClockPayload) => void;
  readonly onGameOver?: (over: GameOverPayload, state: GameState | null) => void;
  readonly onDrawOffer?: (from: string) => void;
  readonly onDrawDecline?: () => void;
  readonly onError?: (message: string) => void;
}

export interface OnlineClient {
  readonly player: OnlinePlayer | null;
  readonly connected: boolean;
  connect(): Promise<OnlinePlayer>;
  queueJoin(timeControl: TimeControlId): void;
  queueLeave(): void;
  move(gameId: string, move: MoveInput): void;
  resign(gameId: string): void;
  offerDraw(gameId: string): void;
  acceptDraw(gameId: string): void;
  declineDraw(gameId: string): void;
  dispose(): void;
}

const GUEST_TIMEOUT_MS = 8_000;

function waitFor<T>(socket: Socket, event: string, timeoutMs = GUEST_TIMEOUT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), timeoutMs);
    socket.once(event, (payload: T) => {
      window.clearTimeout(timer);
      resolve(payload);
    });
  });
}

export function createOnlineClient(options: OnlineClientOptions): OnlineClient {
  let socket: Socket | null = null;
  let player: OnlinePlayer | null = null;
  let connected = false;

  async function connect(): Promise<OnlinePlayer> {
    if (socket?.connected && player) return player;

    const response = await fetch(`${options.serverUrl}/guest`, { method: 'POST' });
    if (!response.ok) throw new Error(`guest sign-in failed (${response.status})`);
    const auth = (await response.json()) as { token: string; player: OnlinePlayer };
    player = auth.player;

    socket = io(options.serverUrl, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 500,
    });
    socket.on(EVENTS.authOk, (payload: AuthOkPayload) => {
      player = payload.player;
      options.onAuth?.(payload.player);
    });
    socket.on(EVENTS.authError, () => options.onError?.('Sign-in rejected'));
    socket.on(EVENTS.queueStatus, (status: QueueStatusPayload) => options.onQueue?.(status));
    socket.on(EVENTS.matchFound, (match: MatchFoundPayload) => options.onMatch?.(match));
    socket.on(EVENTS.gameState, (payload: GameStatePayload) => {
      options.onState?.(deserializeGameState(payload.stateJson), payload.lastMove);
    });
    socket.on(EVENTS.gameClock, (clock: GameClockPayload) => options.onClock?.(clock));
    socket.on(EVENTS.gameOver, (over: GameOverPayload) => {
      const state = over.stateJson ? deserializeGameState(over.stateJson) : null;
      options.onGameOver?.(over, state);
    });
    socket.on(EVENTS.gameDrawOffer, (payload: { from: string }) => options.onDrawOffer?.(payload.from));
    socket.on(EVENTS.gameDrawDecline, () => options.onDrawDecline?.());
    socket.on(EVENTS.gameError, (payload: { reason?: string }) =>
      options.onError?.(payload.reason ?? 'Move rejected'),
    );
    socket.on('connect_error', () => options.onError?.('Cannot reach the server'));

    await waitFor(socket, 'connect');
    socket.emit(EVENTS.auth, { token: auth.token } satisfies AuthPayload);
    await waitFor<AuthOkPayload>(socket, EVENTS.authOk);
    connected = true;
    return player;
  }

  function emit(event: string, payload: unknown): void {
    socket?.emit(event, payload);
  }

  return {
    get player() {
      return player;
    },
    get connected() {
      return connected;
    },
    connect,
    queueJoin(timeControl: TimeControlId): void {
      emit(EVENTS.queueJoin, { timeControl });
    },
    queueLeave(): void {
      emit(EVENTS.queueLeave, {});
    },
    move(gameId: string, move: MoveInput): void {
      emit(EVENTS.gameMove, { gameId, move });
    },
    resign(gameId: string): void {
      emit(EVENTS.gameResign, { gameId });
    },
    offerDraw(gameId: string): void {
      emit(EVENTS.gameDrawOffer, { gameId });
    },
    acceptDraw(gameId: string): void {
      emit(EVENTS.gameDrawAccept, { gameId });
    },
    declineDraw(gameId: string): void {
      emit(EVENTS.gameDrawDecline, { gameId });
    },
    dispose(): void {
      connected = false;
      socket?.disconnect();
      socket = null;
      player = null;
    },
  };
}
