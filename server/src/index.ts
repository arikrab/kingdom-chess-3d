import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server as SocketServer } from 'socket.io';
import { ENGINE_VERSION, FACE_IDS } from '../../src/engine';
import { PROTOCOL_VERSION, TIME_CONTROLS } from '../../src/shared/protocol';
import type { PublicPlayer } from '../../src/shared/protocol';
import { RoomManager } from '../../src/shared/room-manager';
import { GuestAuth } from './auth';
import { readEnv } from './env';
import { attachSockets } from './socket';

const env = readEnv();
const app = Fastify({ logger: true });
// The web client (different origin) calls /guest and the socket.
await app.register(cors, { origin: true });

const auth = new GuestAuth(env.authSecret);
const profiles = new Map<string, PublicPlayer>();
const rooms = new RoomManager();

app.get('/health', async () => ({
  ok: true,
  engineVersion: ENGINE_VERSION,
  protocolVersion: PROTOCOL_VERSION,
  faces: FACE_IDS.length,
  timeControls: Object.keys(TIME_CONTROLS),
}));

// Temporary guest auth (M1 will replace this with Supabase email/password).
app.post('/guest', async () => {
  const session = auth.createGuest();
  profiles.set(session.player.userId, session.player);
  return { token: session.token, player: session.player };
});

const io = new SocketServer(app.server, { cors: { origin: true } });
const sockets = attachSockets({
  io,
  rooms,
  auth,
  profiles,
  matchIntervalMs: env.matchIntervalMs,
  tickIntervalMs: env.tickIntervalMs,
});

async function shutdown(): Promise<void> {
  sockets.dispose();
  io.close();
  await app.close();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

await app.listen({ port: env.port, host: env.host });
