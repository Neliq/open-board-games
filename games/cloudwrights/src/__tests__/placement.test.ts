import { describe, expect, it } from 'vitest';
import {
  applyMove,
  createScenarioMatch,
  enumerateLegal,
  type GameState,
  type MoveResult,
  type PlayerId,
} from '@obg/engine';
import { YIELD, ids } from '../constants';
import { cloudwrights } from '../definition';
import { BOARD } from '../map';
import { enumeratePlace, isPlaceLegal } from '../moves/setup';
import { handOf, tileAt } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;

const table = (players: PlayerId[], a: Arrangement = {}): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, { id: 'placement', players, seed: 7, setup: (d) => arrange(d, a) });
const ok = (r: MoveResult<CloudwrightsG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const sameSet = (a: string[], b: string[]) => a.length === b.length && b.every((x) => a.includes(x));
/** The corner shared by exactly these hexes. */
const corner = (...hexes: string[]) => Object.keys(BOARD.corners).find((c) => sameSet(BOARD.corners[c]!.hexes, hexes))!;
/** The edge between these hexes (one hex for an outer edge needs its corners instead). */
const edge = (a: string, b: string) => Object.keys(BOARD.edges).find((e) => sameSet(BOARD.edges[e]!.hexes, [a, b]))!;
const place = (s: S, p: PlayerId, c: string, e: string) => ok(applyMove(cloudwrights, s, p, { move: 'place', payload: { corner: c, edge: e } }));
/** Places at the first legal spot for whoever is up. */
const auto = (s: S) => {
  const p = s.ctx.currentPlayer;
  return place(s, p, ...(Object.values(enumeratePlace(s, p)[0]!) as [string, string]));
};

const EAST = corner('0,0', '1,0', '1,-1');
// One core tile (1,0) and two face-down frontier tiles.
const FRONTIER_EDGE = corner('1,0', '2,0', '2,-1');
const WEST = corner('-1,0', '-1,1', '-2,1');
const NORTH_WEST = corner('0,-1', '-1,0', '-1,-1');

describe('opening placement', () => {
  it('snakes through the seats, then the last placer rolls', () => {
    let s = table(['p0', 'p1', 'p2'], { current: 'p1' });
    const order: PlayerId[] = [];
    for (let i = 0; i < 6; i++) {
      expect(s.ctx.phase).toBe('setup');
      order.push(s.ctx.currentPlayer);
      s = auto(s).state;
    }
    expect(order).toEqual(['p1', 'p2', 'p0', 'p0', 'p2', 'p1']);
    expect(s.ctx.phase).toBe('roll');
    expect(s.ctx.currentPlayer).toBe('p1');
    expect(Object.values(s.g.buildings).map((b) => b.kind)).toEqual(Array(6).fill('camp'));
    expect(Object.keys(s.g.bridges)).toHaveLength(6);
  });

  it('a camp needs an empty core corner with no building next to it', () => {
    const s = table(['p0', 'p1'], { current: 'p0', buildings: { [EAST]: { owner: 'p1', kind: 'camp' } } });
    const outer = corner('2,1');
    expect(outer).toBeDefined();
    expect(isPlaceLegal(s, 'p0', { corner: outer, edge: BOARD.corners[outer]!.edges[0]! })).toMatch(/core/);
    expect(isPlaceLegal(s, 'p0', { corner: EAST, edge: BOARD.corners[EAST]!.edges[0]! })).toMatch(/taken/);
    const next = BOARD.corners[EAST]!.adjacent[0]!;
    expect(isPlaceLegal(s, 'p0', { corner: next, edge: BOARD.corners[next]!.edges[0]! })).toMatch(/next to/);
    expect(isPlaceLegal(s, 'p0', { corner: 'c:nowhere', edge: 'e:nowhere' })).toMatch(/corner/);
    expect(isPlaceLegal(s, 'p0', { corner: WEST, edge: BOARD.corners[WEST]!.edges[0]! })).toBe(true);
    expect(enumeratePlace(s, 'p0').some((pl) => pl.corner === EAST || pl.corner === next)).toBe(false);
  });

  it('the bridge must touch the new camp and be free', () => {
    const taken = BOARD.corners[WEST]!.edges[0]!;
    const s = table(['p0', 'p1'], { current: 'p0', bridges: { [taken]: 'p1' } });
    expect(isPlaceLegal(s, 'p0', { corner: WEST, edge: BOARD.corners[EAST]!.edges[0]! })).toMatch(/touch/);
    expect(isPlaceLegal(s, 'p0', { corner: WEST, edge: taken })).toMatch(/bridge/);
    const legal = enumeratePlace(s, 'p0').filter((pl) => pl.corner === WEST);
    expect(new Set(legal.map((pl) => pl.edge))).toEqual(new Set(BOARD.corners[WEST]!.edges.filter((e) => e !== taken)));
    expect(enumerateLegal(cloudwrights, s, 'p0').length).toBe(enumeratePlace(s, 'p0').length);
    expect(applyMove(cloudwrights, s, 'p0', { move: 'place', payload: { corner: WEST, edge: taken } }).ok).toBe(false);
  });

  it('setup bridges never flip tiles; only the second camp collects face-up income', () => {
    let s = table(['p0', 'p1'], { current: 'p0' });
    const frontierBefore = Object.fromEntries(Object.entries(s.table.zones).filter(([id]) => id.startsWith('frontier:')));

    s = place(s, 'p0', EAST, edge('0,0', '1,0')).state;
    expect(handOf(s, 'p0')).toEqual({});
    s = place(s, 'p1', WEST, edge('-1,0', '-1,1')).state;
    const p1Second = ok(applyMove(cloudwrights, s, 'p1', { move: 'place', payload: { corner: NORTH_WEST, edge: edge('0,-1', '-1,0') } }));
    s = p1Second.state;
    const expected: Record<string, number> = {};
    for (const k of BOARD.corners[NORTH_WEST]!.hexes) {
      const t = tileAt(s, k);
      if (t) expected[YIELD[t.kind]] = (expected[YIELD[t.kind]] ?? 0) + 1;
    }
    expect(handOf(s, 'p1')).toEqual(expected);
    expect(handOf(s, 'p0')).toEqual({});

    s = place(s, 'p0', FRONTIER_EDGE, edge('1,0', '2,0')).state;
    expect(handOf(s, 'p0')).toEqual({ [YIELD[tileAt(s, '1,0')!.kind]]: 1 });
    expect(tileAt(s, '2,0')).toBeNull();
    expect(s.g.flips).toEqual({ p0: 0, p1: 0 });
    expect(Object.fromEntries(Object.entries(s.table.zones).filter(([id]) => id.startsWith('frontier:')))).toEqual(frontierBefore);
    expect(s.table.zones[ids.island('2,0')]!.entities).toEqual([]);
    expect(s.g.buildings[FRONTIER_EDGE]).toEqual({ owner: 'p0', kind: 'camp' });
    expect(s.g.bridges[edge('1,0', '2,0')]).toBe('p0');
    expect(s.ctx.phase).toBe('roll');
    expect(s.ctx.currentPlayer).toBe('p0');
  });
});
