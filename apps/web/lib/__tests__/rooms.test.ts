// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { actorOf, enumerateLegal } from '@obg/engine';
import { lilyLeap } from '@obg/lily-leap';
import { createRoom, findRoom, joinRoom, moveInRoom, restartRoom, startRoom, watchRoom, type RoomSnapshot } from '../rooms';

function twoPlayerGame() {
  const host = createRoom('lily-leap', 'Ann');
  const guest = joinRoom(host.code, ' Bob ');
  const snaps: Record<'p1' | 'p2', RoomSnapshot[]> = { p1: [], p2: [] };
  const stop1 = watchRoom(host.code, host.token, (s) => snaps.p1.push(s));
  const stop2 = watchRoom(host.code, guest.token, (s) => snaps.p2.push(s));
  startRoom(host.code, host.token, undefined);
  return { code: host.code, tokens: { p1: host.token, p2: guest.token }, snaps, stop: () => (stop1(), stop2()) };
}

describe('online rooms', () => {
  it('lobby: unique trimmed names, host-only start, no joining once started', () => {
    const { code, token } = createRoom('lily-leap', 'Ann');
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    expect(() => joinRoom(code, 'ann')).toThrow(/already has that name/);
    const guest = joinRoom(code.toLowerCase(), 'Bob');
    expect(() => startRoom(code, guest.token, undefined)).toThrow(/Only the host/);
    startRoom(code, token, undefined);
    expect(() => joinRoom(code, 'Cy')).toThrow(/already started/);
    expect(() => createRoom('nope', 'Ann')).toThrow(/Unknown game/);
  });

  it('each seat sees only its own secret, and only the actor may move', () => {
    const g = twoPlayerGame();
    const v1 = g.snaps.p1.at(-1)!.match!.view;
    const v2 = g.snaps.p2.at(-1)!.match!.view;
    expect(v1.table.zones['secret:p1']!.entities[0]).not.toMatch(/^hidden:/);
    expect(v1.table.zones['secret:p2']!.entities[0]).toMatch(/^hidden:/);
    expect(v2.table.zones['secret:p1']!.entities[0]).toMatch(/^hidden:/);
    expect(v1.ctx.rng).toEqual({ kind: 'redacted' });

    const state = findRoom(g.code)!.state!;
    const actor = actorOf(state.ctx) as 'p1' | 'p2';
    const other = actor === 'p1' ? 'p2' : 'p1';
    const move = enumerateLegal(lilyLeap, state, actor)[0]!;
    expect(() => moveInRoom(g.code, g.tokens[other], move)).toThrow(/not your turn/);
    expect(() => moveInRoom(g.code, 'forged', move)).toThrow(/not seated/);

    const before = g.snaps.p2.at(-1)!.version;
    moveInRoom(g.code, g.tokens[actor], move);
    const after = g.snaps.p2.at(-1)!;
    expect(after.version).toBe(before + 1);
    expect(after.match!.events.length).toBeGreaterThan(0);

    restartRoom(g.code, g.tokens.p1); // not over yet: ignored
    expect(g.snaps.p2.at(-1)!.version).toBe(before + 1);
    g.stop();
  });
});
