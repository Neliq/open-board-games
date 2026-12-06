import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, enumerateLegal, type GameState, type MoveResult, type PlayerId } from '@obg/engine';
import { cloudwrights } from '../definition';
import { BOARD } from '../map';
import { connectedCorners } from '../moves/build';
import { piecesLeft } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
const table = (a: Arrangement = {}, tweak: (d: S) => void = () => {}): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'build',
    players: ['p0', 'p1'],
    seed: 5,
    setup: (d) => {
      arrange(d, { phase: 'act', current: 'p0', dice: [2, 3], ...a });
      tweak(d);
    },
  });
const ok = (r: MoveResult<CloudwrightsG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const fail = (r: MoveResult<CloudwrightsG>) => {
  if (r.ok) throw new Error('expected a rejection');
  return r.error;
};
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const corner = (...hexes: string[]) => Object.keys(BOARD.corners).find((c) => sameSet(BOARD.corners[c]!.hexes, hexes))!;
const edge = (a: string, b: string) => Object.keys(BOARD.edges).find((e) => sameSet(BOARD.edges[e]!.hexes, [a, b]))!;
const build = (s: S, kind: string, at: string, p: PlayerId = 'p0') =>
  applyMove(cloudwrights, s, p, { move: 'build', payload: { kind, at } });

// A chain of corners east of the core: EAST - C1 - C2 - C3 (C3 touches only face-down tiles).
const EAST = corner('0,0', '1,0', '1,-1');
const C1 = corner('1,0', '1,-1', '2,-1');
const C2 = corner('1,0', '2,-1', '2,0');
const C3 = corner('2,-1', '2,0', '3,-1');
const E1 = edge('1,0', '1,-1'); // EAST - C1
const E2 = edge('1,0', '2,-1'); // C1 - C2
const E3 = edge('2,-1', '2,0'); // C2 - C3
const rich = { timber: 5, grain: 5, stone: 5, crystal: 5 };
const camp = { owner: 'p0', kind: 'camp' } as const;

describe('bridges', () => {
  it('must touch your own building or bridge', () => {
    const s = table({ hands: { p0: rich }, buildings: { [EAST]: camp } });
    expect(fail(build(s, 'bridge', E2))).toMatch(/touch/);
    expect(fail(build(s, 'bridge', 'e:nowhere'))).toMatch(/edge/);
    const r = ok(build(s, 'bridge', E1));
    expect(r.state.g.bridges[E1]).toBe('p0');
    expect(r.state.g.hands.p0).toEqual({ timber: 4, grain: 5, stone: 4, crystal: 5 });
    expect(r.events).toContainEqual({ type: 'Built', player: 'p0', kind: 'bridge', at: E1 });
    // The new bridge extends the network.
    expect(ok(build(r.state, 'bridge', E2)).state.g.bridges[E2]).toBe('p0');
    expect(fail(build(r.state, 'bridge', E1))).toMatch(/already/);
  });

  it('does not extend through a corner holding a rival camp', () => {
    const s = table({
      hands: { p0: rich },
      buildings: { [EAST]: camp, [C1]: { owner: 'p1', kind: 'camp' } },
      bridges: { [E1]: 'p0' },
    });
    expect(connectedCorners(s, 'p0').has(C1)).toBe(false);
    expect(fail(build(s, 'bridge', E2))).toMatch(/touch/);
    // A rival's own bridge does not extend your network either.
    const t = table({ hands: { p0: rich }, buildings: { [EAST]: camp }, bridges: { [E1]: 'p1' } });
    expect(fail(build(t, 'bridge', E2))).toMatch(/touch/);
  });

  it('is rejected when no bridges are left', () => {
    const far = Object.keys(BOARD.edges).filter((e) => e !== E1).slice(0, 13);
    const s = table({
      hands: { p0: rich },
      buildings: { [EAST]: camp },
      bridges: Object.fromEntries(far.map((e) => [e, 'p0'])),
    });
    expect(piecesLeft(s, 'p0').bridge).toBe(0);
    expect(fail(build(s, 'bridge', E1))).toMatch(/no bridges left/);
  });
});

describe('camps', () => {
  const chain = { buildings: { [EAST]: camp }, bridges: { [E1]: 'p0', [E2]: 'p0', [E3]: 'p0' } };

  it('needs a face-up tile, an own bridge touching it and no building next to it', () => {
    const s = table({ hands: { p0: rich }, ...chain });
    expect(fail(build(s, 'camp', C1))).toMatch(/next to/);
    expect(fail(build(s, 'camp', corner('-1,0', '-1,1', '-2,1')))).toMatch(/bridge/);
    expect(fail(build(s, 'camp', C3))).toMatch(/face-up/);
    const r = ok(build(s, 'camp', C2));
    expect(r.state.g.buildings[C2]).toEqual(camp);
    expect(r.state.g.hands.p0).toEqual({ timber: 3, grain: 4, stone: 5, crystal: 5 });
  });

  it('a camp may touch a tile flipped later', () => {
    const s = table({ hands: { p0: rich }, ...chain, tiles: { '2,0': 'faceUp' } });
    expect(build(s, 'camp', C3).ok).toBe(true);
  });

  it('is rejected when no camps are left', () => {
    const far = Object.keys(BOARD.corners).filter((c) => c !== C2 && c !== EAST && c !== C1).slice(0, 5);
    const s = table({
      hands: { p0: rich },
      ...chain,
      buildings: { [EAST]: camp, ...Object.fromEntries(far.map((c) => [c, camp])) },
    });
    // EAST itself is one of the six, so free a slot count check: 6 camps placed leaves none.
    expect(piecesLeft(s, 'p0').camp).toBeLessThanOrEqual(0);
    expect(fail(build(s, 'camp', C2))).toMatch(/no camps left/);
  });
});

describe('villages', () => {
  it('upgrade only your own camp and return it to the supply', () => {
    const s = table({
      hands: { p0: rich },
      buildings: { [EAST]: camp, [C2]: { owner: 'p1', kind: 'camp' } },
    });
    expect(fail(build(s, 'village', C2))).toMatch(/your camps/);
    expect(fail(build(s, 'village', C1))).toMatch(/your camps/);
    const before = piecesLeft(s, 'p0');
    const r = ok(build(s, 'village', EAST));
    expect(r.state.g.buildings[EAST]).toEqual({ owner: 'p0', kind: 'village' });
    expect(piecesLeft(r.state, 'p0')).toEqual({ ...before, camp: before.camp + 1, village: before.village - 1 });
    expect(r.state.g.hands.p0).toEqual({ timber: 5, grain: 3, stone: 3, crystal: 4 });
    expect(fail(build(r.state, 'village', EAST))).toMatch(/your camps/);
  });

  it('no villages left is rejected', () => {
    const others = Object.keys(BOARD.corners).filter((c) => c !== EAST).slice(0, 4);
    const s = table({
      hands: { p0: rich },
      buildings: { [EAST]: camp, ...Object.fromEntries(others.map((c) => [c, { owner: 'p0', kind: 'village' as const }])) },
    });
    expect(fail(build(s, 'village', EAST))).toMatch(/no villages left/);
  });
});

describe('paying', () => {
  const base = { buildings: { [EAST]: camp } };
  it('gold pays missing resources one for one', () => {
    const s = table({ hands: { p0: { gold: 2 } }, ...base });
    expect(ok(build(s, 'bridge', E1)).state.g.hands.p0).toEqual({});
    const t = table({ hands: { p0: { timber: 1, gold: 1 } }, ...base });
    expect(ok(build(t, 'bridge', E1)).state.g.hands.p0).toEqual({});
    const u = table({ hands: { p0: { timber: 1, gold: 3 } }, ...base });
    expect(ok(build(u, 'bridge', E1)).state.g.hands.p0).toEqual({ gold: 2 });
    // Wild exactly once per missing card: 1 gold cannot cover 2 missing.
    expect(fail(build(table({ hands: { p0: { gold: 1 } }, ...base }), 'bridge', E1))).toMatch(/pay/);
  });

  it('nothing else is wild', () => {
    const s = table({ hands: { p0: { timber: 5, grain: 5, crystal: 5 } }, ...base });
    expect(fail(build(s, 'bridge', E1))).toMatch(/pay/);
  });

  it('enumerates only affordable, legal builds', () => {
    const s = table({ hands: { p0: { timber: 1, stone: 1 } }, ...base });
    const moves = enumerateLegal(cloudwrights, s, 'p0');
    const builds = moves.filter((m) => m.move === 'build');
    expect(builds.length).toBeGreaterThan(0);
    expect(builds.every((m) => (m.payload as { kind: string }).kind === 'bridge')).toBe(true);
  });
});

describe('charters and tailwind', () => {
  const base = { buildings: { [EAST]: camp }, hands: { p0: { timber: 3, stone: 3 } } };
  it('Sky Ferry makes the first bridge each turn cost 1 timber', () => {
    const s = table({ ...base, cards: { p0: ['card:skyFerry:0'] } });
    const r = ok(build(s, 'bridge', E1));
    expect(r.state.g.hands.p0).toEqual({ timber: 2, stone: 3 });
    expect(r.state.g.turn.ferryUsed).toBe(true);
    expect(ok(build(r.state, 'bridge', E2)).state.g.hands.p0).toEqual({ timber: 1, stone: 2, gold: 1 });
  });

  it('free bridges cost nothing and are used up first', () => {
    const s = table(base, (d) => {
      d.g.turn.freeBridges = 1;
    });
    const r = ok(build(s, 'bridge', E1));
    expect(r.state.g.hands.p0).toEqual({ timber: 3, stone: 3 });
    expect(r.state.g.turn.freeBridges).toBe(0);
    expect(ok(build(r.state, 'bridge', E2)).state.g.hands.p0).toEqual({ timber: 2, stone: 2, gold: 1 });
  });
});
