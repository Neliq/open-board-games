import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, type GameState, type MoveResult, type PlayerId } from '@obg/engine';
import { cloudwrights } from '../definition';
import { BOARD } from '../map';
import { isFaceUp } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
const table = (a: Arrangement = {}): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'explore',
    players: ['p0', 'p1'],
    seed: 5,
    setup: (d) => arrange(d, { phase: 'act', current: 'p0', dice: [2, 3], ...a }),
  });
const ok = (r: MoveResult<CloudwrightsG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const corner = (...hexes: string[]) => Object.keys(BOARD.corners).find((c) => sameSet(BOARD.corners[c]!.hexes, hexes))!;
const edge = (a: string, b: string) => Object.keys(BOARD.edges).find((e) => sameSet(BOARD.edges[e]!.hexes, [a, b]))!;
const bridge = (s: S, at: string, p: PlayerId = 'p0') =>
  ok(applyMove(cloudwrights, s, p, { move: 'build', payload: { kind: 'bridge', at } }));

const EAST = corner('0,0', '1,0', '1,-1');
const C2 = corner('1,0', '2,-1', '2,0');
const E1 = edge('1,0', '1,-1');
const E2 = edge('1,0', '2,-1');
const E3 = edge('2,-1', '2,0');
const camp = { owner: 'p0', kind: 'camp' } as const;
const rich = { timber: 9, stone: 9 };
const start = (a: Arrangement = {}) =>
  table({ hands: { p0: rich }, buildings: { [EAST]: camp }, bridges: { [E1]: 'p0' }, ...a });

describe('exploring', () => {
  it('a bridge on a face-down tile flips it and pays 1 gold', () => {
    const s = start({ tiles: { '2,-1': { kind: 'forest', face: 5 } } });
    expect(isFaceUp(s, '2,-1')).toBe(false);
    const r = bridge(s, E2);
    expect(isFaceUp(r.state, '2,-1')).toBe(true);
    expect(r.state.g.hands.p0).toEqual({ timber: 8, stone: 8, gold: 1 });
    expect(r.state.g.flips.p0).toBe(1);
    expect(r.events).toContainEqual({ type: 'Flipped', hex: '2,-1', tile: { kind: 'forest', face: 5 }, player: 'p0' });
  });

  it('a bridge between two face-down tiles flips both', () => {
    const s = start({ bridges: { [E1]: 'p0', [E2]: 'p0' } });
    const r = bridge(s, E3);
    expect(isFaceUp(r.state, '2,-1') && isFaceUp(r.state, '2,0')).toBe(true);
    expect(r.state.g.flips.p0).toBe(2);
    expect(r.state.g.hands.p0!.gold).toBe(2);
    expect(r.events.filter((e) => e.type === 'Flipped')).toHaveLength(2);
  });

  it('an already face-up tile pays nothing', () => {
    const r = bridge(start({ tiles: { '2,-1': 'faceUp' } }), E2);
    expect(r.state.g.hands.p0!.gold).toBeUndefined();
    expect(r.state.g.flips.p0 ?? 0).toBe(0);
  });

  it('a Prospector pays 2 gold per tile', () => {
    const r = bridge(start({ cards: { p0: ['card:prospector:0'] } }), E2);
    expect(r.state.g.hands.p0!.gold).toBe(2);
  });

  it('a flipped tile produces from the next roll on, not this turn', () => {
    const s = start({
      buildings: { [EAST]: camp, [C2]: camp },
      tiles: {
        '2,-1': { kind: 'forest', face: 5 },
        '2,0': { kind: 'fields', face: 8 },
        '0,0': { kind: 'quarry', face: 9 },
        '1,0': { kind: 'quarry', face: 9 },
        '1,-1': { kind: 'quarry', face: 9 },
      },
    });
    const r = bridge(s, E2);
    expect(r.events.some((e) => e.type === 'Produced')).toBe(false);
    const next = structuredClone(r.state);
    next.ctx.phase = 'nudge';
    next.g.dice = [5, 1];
    const p = ok(applyMove(cloudwrights, next, 'p0', { move: 'produce', payload: {} }));
    const produced = p.events.find((e) => e.type === 'Produced') as unknown as { gains: Record<string, Record<string, number>> };
    // Only the camp on C2 touches the newly flipped forest showing 5.
    expect(produced.gains.p0).toEqual({ timber: 1 });
  });
});

describe('Pathfinder banner', () => {
  it('the first to reach 3 flips takes it, worth 2 points', () => {
    const s = start({ flips: { p0: 2 } });
    const r = bridge(s, E2);
    expect(r.state.g.banner).toBe('p0');
    expect(r.events).toContainEqual({ type: 'BannerTaken', player: 'p0' });
    expect(bridge(start({ flips: { p0: 1 } }), E2).state.g.banner).toBeNull();
  });

  it('a rival with equal flips does not take it; with more does', () => {
    const equal = bridge(start({ flips: { p0: 2, p1: 3 }, banner: 'p1' }), E2);
    expect(equal.state.g.banner).toBe('p1');
    expect(equal.events.some((e) => e.type === 'BannerTaken')).toBe(false);
    const more = bridge(start({ flips: { p0: 3, p1: 3 }, banner: 'p1' }), E2);
    expect(more.state.g.banner).toBe('p0');
    expect(more.events).toContainEqual({ type: 'BannerTaken', player: 'p0' });
  });

  it('the holder flipping further keeps it without a new event', () => {
    const r = bridge(start({ flips: { p0: 3 }, banner: 'p0' }), E2);
    expect(r.state.g.banner).toBe('p0');
    expect(r.events.some((e) => e.type === 'BannerTaken')).toBe(false);
  });
});
