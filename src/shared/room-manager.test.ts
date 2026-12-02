import { describe, expect, it } from 'vitest';
import { DEFAULT_DISCONNECT_GRACE_MS, RoomManager } from './room-manager';

const T0 = 1_700_000_000_000;

function manager(): RoomManager {
  return new RoomManager({ disconnectGraceMs: DEFAULT_DISCONNECT_GRACE_MS });
}

function create(manager: RoomManager, timeControl: 'blitz-5' | 'rapid-15-10' = 'blitz-5') {
  return manager.createRoom({
    id: 'r1',
    whiteId: 'w',
    blackId: 'b',
    timeControl,
    now: T0,
  });
}

const doubleStep = {
  from: { face: 'north', row: 6, col: 0 },
  to: { face: 'north', row: 4, col: 0 },
} as const;

describe('room-manager — rooms', () => {
  it('creates a playing room and finds it by player', () => {
    const m = manager();
    const room = create(m);
    expect(room.session.status).toBe('playing');
    expect(m.roomForUser('w')?.id).toBe('r1');
    expect(m.roomForUser('b')?.id).toBe('r1');
    expect(m.roomForUser('stranger')).toBeUndefined();
    expect(m.stateOf('r1')?.moveHistory).toHaveLength(0);
  });

  it('applies a player move and rejects the wrong player', () => {
    const m = manager();
    create(m);
    const ok = m.move('r1', 'w', doubleStep, T0 + 1_000);
    expect(ok.error).toBeUndefined();
    expect(ok.room?.session.state.moveHistory).toHaveLength(1);
    expect(ok.room?.session.state.activePlayer).toBe('black');
    const wrong = m.move('r1', 'w', doubleStep, T0 + 2_000);
    expect(wrong.error).toBe('not-your-turn');
  });

  it('reports unknown rooms', () => {
    const m = manager();
    expect(m.move('nope', 'w', doubleStep, T0).error).toBe('unknown-room');
    expect(m.resign('nope', 'w', T0).error).toBe('unknown-room');
  });

  it('adds and removes spectators while playing', () => {
    const m = manager();
    create(m);
    expect(m.joinSpectator('r1', 'sock-1')).toBe(true);
    expect(m.get('r1')?.spectators.has('sock-1')).toBe(true);
    m.leaveSpectator('r1', 'sock-1');
    expect(m.get('r1')?.spectators.has('sock-1')).toBe(false);
    expect(m.joinSpectator('missing', 'sock-1')).toBe(false);
  });
});

describe('room-manager — endings', () => {
  it('resigning finishes the game', () => {
    const m = manager();
    create(m);
    const update = m.resign('r1', 'w', T0 + 500);
    expect(update.ended).toEqual({ winner: 'black', reason: 'resign' });
    expect(update.room?.session.status).toBe('finished');
    expect(m.joinSpectator('r1', 'sock-1')).toBe(false);
  });

  it('runs the draw-offer handshake', () => {
    const m = manager();
    create(m);
    expect(m.offerDraw('r1', 'w').ok).toBe(true);
    expect(m.acceptDraw('r1', 'w', T0 + 100).reason).toBe('own-offer');
    expect(m.declineDraw('r1', 'b').ok).toBe(true);
    expect(m.get('r1')?.drawOffer).toBeNull();
    expect(m.acceptDraw('r1', 'b', T0 + 200).reason).toBe('no-offer');

    m.offerDraw('r1', 'w');
    const accepted = m.acceptDraw('r1', 'b', T0 + 300);
    expect(accepted.ok).toBe(true);
    expect(accepted.ended).toEqual({ winner: null, reason: 'draw' });
  });

  it('flags a falling clock on tick', () => {
    const m = manager();
    create(m);
    const finished = m.tick(T0 + 300_001);
    expect(finished).toHaveLength(1);
    expect(finished[0]?.ended).toEqual({ winner: 'black', reason: 'timeout' });
  });

  it('forfeits a player whose disconnect grace expires', () => {
    const m = new RoomManager({ disconnectGraceMs: 5_000 });
    create(m);
    m.markDisconnected('r1', 'b', T0 + 1_000);
    expect(m.tick(T0 + 5_999)).toHaveLength(0);
    const finished = m.tick(T0 + 6_000);
    expect(finished[0]?.ended).toEqual({ winner: 'white', reason: 'abandon' });
  });

  it('cancels the grace window on reconnect', () => {
    const m = new RoomManager({ disconnectGraceMs: 5_000 });
    create(m);
    m.markDisconnected('r1', 'b', T0 + 1_000);
    m.markReconnected('r1', 'b');
    expect(m.tick(T0 + 60_000)).toHaveLength(0);
    expect(m.get('r1')?.session.status).toBe('playing');
  });

  it('adds the time-control increment to the mover clock', () => {
    const m = manager();
    create(m, 'rapid-15-10');
    m.move('r1', 'w', doubleStep, T0 + 1_000);
    expect(m.get('r1')?.session.whiteMs).toBe(900_000 - 1_000 + 10_000);
  });
});
