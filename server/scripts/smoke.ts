/**
 * End-to-end smoke test for the multiplayer server (in-memory, two guests).
 *
 * Usage: with the server running on PORT (default 3000):
 *   npx tsx scripts/smoke.ts
 * Exit code 0 = the full queue → match → move → resign flow worked.
 */

import { io as connect } from 'socket.io-client';
import { deserializeGameState } from '../../src/engine';
import { EVENTS } from '../../src/shared/protocol';
import type {
  AuthOkPayload,
  AuthPayload,
  GameMovePayload,
  GameOverPayload,
  GameStatePayload,
  MatchFoundPayload,
} from '../../src/shared/protocol';

const base = `http://127.0.0.1:${process.env.PORT ?? '3000'}`;
const timeout = (ms: number): NodeJS.Timeout => setTimeout(() => {
  console.error('smoke: timeout');
  process.exit(1);
}, ms);
timeout(10_000);

async function guest(): Promise<{ token: string; userId: string }> {
  const res = await fetch(`${base}/guest`, { method: 'POST' });
  if (!res.ok) throw new Error(`/guest ${res.status}`);
  return (await res.json()) as { token: string; userId: string };
}

function waitFor<T>(socket: ReturnType<typeof connect>, event: string): Promise<T> {
  return new Promise((resolve) => socket.once(event, (payload: T) => resolve(payload)));
}

/** Wait for the game.state whose move list has exactly `ply` moves. */
function waitForPly(
  socket: ReturnType<typeof connect>,
  gameId: string,
  ply: number,
): Promise<GameStatePayload> {
  return new Promise((resolve) => {
    const handler = (payload: GameStatePayload): void => {
      if (payload.gameId !== gameId) return;
      if (deserializeGameState(payload.stateJson).moveHistory.length !== ply) return;
      socket.off(EVENTS.gameState, handler);
      resolve(payload);
    };
    socket.on(EVENTS.gameState, handler);
  });
}

async function main(): Promise<void> {
  const a = await guest();
  const b = await guest();
  const socketA = connect(base, { transports: ['websocket'] });
  const socketB = connect(base, { transports: ['websocket'] });
  await Promise.all([waitFor(socketA, 'connect'), waitFor(socketB, 'connect')]);

  socketA.emit(EVENTS.auth, { token: a.token } satisfies AuthPayload);
  socketB.emit(EVENTS.auth, { token: b.token } satisfies AuthPayload);
  const [authA, authB] = await Promise.all([
    waitFor<AuthOkPayload>(socketA, EVENTS.authOk),
    waitFor<AuthOkPayload>(socketB, EVENTS.authOk),
  ]);
  if (authA.player.elo !== 800 || authB.player.guest !== true) throw new Error('bad profile');

  const matchedA = waitFor<MatchFoundPayload>(socketA, EVENTS.matchFound);
  const matchedB = waitFor<MatchFoundPayload>(socketB, EVENTS.matchFound);
  socketA.emit(EVENTS.queueJoin, { timeControl: 'blitz-5' });
  socketB.emit(EVENTS.queueJoin, { timeControl: 'blitz-5' });
  const [matchA, matchB] = await Promise.all([matchedA, matchedB]);
  if (matchA.gameId !== matchB.gameId) throw new Error('different games');
  if (matchA.color === matchB.color) throw new Error('same colour');

  const white = matchA.color === 'white' ? socketA : socketB;
  const black = matchA.color === 'white' ? socketB : socketA;
  const gameId = matchA.gameId;

  const statePromise = waitForPly(black, gameId, 1);
  white.emit(EVENTS.gameMove, {
    gameId,
    move: { from: { face: 'north', row: 6, col: 0 }, to: { face: 'north', row: 4, col: 0 } },
  } satisfies GameMovePayload);
  const statePayload = await statePromise;
  const state = deserializeGameState(statePayload.stateJson);
  if (state.moveHistory.length !== 1) throw new Error('move not applied');
  if (state.activePlayer !== 'black') throw new Error('turn not flipped');

  const overPromise = waitFor<GameOverPayload>(white, EVENTS.gameOver);
  black.emit(EVENTS.gameResign, { gameId });
  const over = await overPromise;
  if (over.winner !== 'white' || over.reason !== 'resign') throw new Error('bad result');

  socketA.close();
  socketB.close();
  console.log('smoke: OK — auth, queue, match, move, resign');
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error('smoke: failed', error);
  process.exit(1);
});
