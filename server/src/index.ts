import Fastify from 'fastify';
import { Server as SocketServer } from 'socket.io';
import { ENGINE_VERSION, FACE_IDS } from '../../src/engine';
import { PROTOCOL_VERSION, TIME_CONTROLS } from '../../src/shared/protocol';
import { readEnv } from './env';

const env = readEnv();
const app = Fastify({ logger: true });

app.get('/health', async () => ({
  ok: true,
  engineVersion: ENGINE_VERSION,
  protocolVersion: PROTOCOL_VERSION,
  faces: FACE_IDS.length,
  timeControls: Object.keys(TIME_CONTROLS),
}));

const io = new SocketServer(app.server, { cors: { origin: true } });

io.on('connection', (socket) => {
  // Proves the game engine is shared between the client and the server.
  socket.emit('server.welcome', {
    engineVersion: ENGINE_VERSION,
    protocolVersion: PROTOCOL_VERSION,
    faces: FACE_IDS.length,
    socketId: socket.id,
  });
});

async function shutdown(): Promise<void> {
  io.close();
  await app.close();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

await app.listen({ port: env.port, host: env.host });
