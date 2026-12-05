import { describe, expect, it } from 'vitest';
import { hexKey, neighbors } from '@obg/components/boards/hex';
import { createMatch, createScenarioMatch, type GameState } from '@obg/engine';
import { CARDS, hasCharter } from '../cards';
import { BASE, TILE_COUNTS, TILE_KINDS, YIELD, ids } from '../constants';
import { cloudwrights } from '../definition';
import { ARCHIPELAGO, BOARD } from '../map';
import { isFaceUp, piecesLeft, pointsOf, tileAt } from '../queries';
import { snakeOrder } from '../moves/setup';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG, TileProps } from '../state';

type S = GameState<CloudwrightsG>;
const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const match = (seed: number, n = 3): S => createMatch(cloudwrights, { players: names(n), seed });
const zone = (s: S, id: string) => s.table.zones[id]!.entities;

/** Every tile by hex, read from the full state (face-up or face-down). */
function tiles(s: S): Map<string, TileProps> {
  const out = new Map<string, TileProps>();
  for (const h of [...ARCHIPELAGO.core, ...ARCHIPELAGO.frontier]) {
    const k = hexKey(h);
    const [id] = [...zone(s, ids.island(k)), ...(s.table.zones[ids.frontier(k)]?.entities ?? [])];
    out.set(k, s.table.entities[id!]!.props as unknown as TileProps);
  }
  return out;
}

const SEEDS = Array.from({ length: 50 }, (_, i) => i);
const coreKeys = ARCHIPELAGO.core.map(hexKey);

describe('cloudwrights setup', () => {
  it('core tiles lie face up, frontier tiles face down in hidden zones', () => {
    const s = match(1);
    for (const k of coreKeys) {
      expect(s.table.zones[ids.island(k)]).toMatchObject({ visibility: 'public' });
      expect(zone(s, ids.island(k))).toHaveLength(1);
      expect(s.table.zones[ids.frontier(k)]).toBeUndefined();
    }
    for (const h of ARCHIPELAGO.frontier) {
      const k = hexKey(h);
      expect(zone(s, ids.island(k))).toEqual([]);
      expect(s.table.zones[ids.frontier(k)]).toMatchObject({ visibility: 'hidden' });
      expect(zone(s, ids.frontier(k))).toHaveLength(1);
    }
  });

  it.each(SEEDS)('seed %i: kinds and faces follow the dealing rules', (seed) => {
    const t = tiles(match(seed));
    const kinds = [...t.values()].map((p) => p.kind);
    for (const kind of TILE_KINDS) expect(kinds.filter((k) => k === kind)).toHaveLength(TILE_COUNTS[kind]);

    const core = coreKeys.map((k) => t.get(k)!);
    expect(core.some((p) => p.kind === 'gold')).toBe(false);
    for (const base of BASE) expect(core.some((p) => YIELD[p.kind] === base), base).toBe(true);

    const faces = [...t.values()].map((p) => p.face);
    for (let f = 1; f <= 6; f++) expect([3, 4]).toContain(faces.filter((x) => x === f).length);

    for (const h of ARCHIPELAGO.core) {
      for (const n of neighbors(h)) {
        const other = t.get(hexKey(n));
        if (other && coreKeys.includes(hexKey(n))) expect(other.face).not.toBe(t.get(hexKey(h))!.face);
      }
    }
  });

  it('builds a 30-card deck and deals 4 to the market', () => {
    const s = match(2);
    expect(Object.values(CARDS).reduce((n, c) => n + c.count, 0)).toBe(30);
    expect(s.table.zones[ids.DECK]).toMatchObject({ visibility: 'hidden', ordered: true });
    expect(zone(s, ids.DECK)).toHaveLength(26);
    for (let i = 0; i < 4; i++) {
      expect(s.table.zones[ids.slot(i)]).toMatchObject({ visibility: 'public' });
      expect(zone(s, ids.slot(i))).toHaveLength(1);
    }
    const cards = Object.values(s.table.entities).filter((e) => e.type === 'card');
    expect(cards).toHaveLength(30);
    expect(s.table.entities['card:greatBeacon:1']).toEqual({ id: 'card:greatBeacon:1', type: 'card', props: { key: 'greatBeacon' } });
    expect(zone(s, ids.DISCARD)).toEqual([]);
    expect(zone(s, ids.cards('p0'))).toEqual([]);
  });

  it('starts in the setup phase with empty hands and a fresh turn', () => {
    const s = match(3);
    expect(s.ctx.phase).toBe('setup');
    expect(s.g).toEqual({
      hands: { p0: {}, p1: {}, p2: {} },
      buildings: {},
      bridges: {},
      storm: null,
      dice: null,
      flips: { p0: 0, p1: 0, p2: 0 },
      banner: null,
      offer: null,
      turn: { offers: 0, eventPlayed: false, ferryUsed: false, lensUsed: false, freeBridges: 0 },
    });
  });

  it('deals by seed', () => {
    expect(match(5).table).toEqual(match(5).table);
    expect(match(5).table).not.toEqual(match(6).table);
  });

  it('seats 2 to 4 players', () => {
    expect(() => match(1, 1)).toThrow(/2-4 players/);
    expect(() => match(1, 5)).toThrow(/2-4 players/);
  });
});

const C = Object.keys(BOARD.corners);
const E = Object.keys(BOARD.edges);
const arranged = (a: Arrangement, players = ['p0', 'p1']) =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, { id: 'arranged', players, seed: 4, setup: (d) => arrange(d, a) });

describe('queries and arrange', () => {
  const s = createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'queries',
    players: ['p0', 'p1'],
    seed: 4,
    setup: (d) => {
      arrange(d, {
        buildings: { [C[0]!]: { owner: 'p0', kind: 'camp' }, [C[1]!]: { owner: 'p0', kind: 'village' }, [C[2]!]: { owner: 'p1', kind: 'camp' } },
        bridges: { [E[0]!]: 'p0', [E[1]!]: 'p0' },
        flipped: ['3,-1'],
        cards: { p0: ['card:greatBeacon:0', 'card:skyShrine:2', 'card:granary:0', 'card:gale:0'] },
        current: 'p1',
        phase: 'act',
      });
      d.g.banner = 'p0';
    },
  });

  it('scores buildings, monuments and the banner', () => {
    expect(pointsOf(s, 'p0')).toBe(1 + 2 + 2 + 1 + 2);
    expect(pointsOf(s, 'p1')).toBe(1);
    expect(piecesLeft(s, 'p0')).toEqual({ bridge: 11, camp: 4, village: 3 });
  });

  it('knows charters and flipped tiles', () => {
    expect(hasCharter(s, 'p0', 'granary')).toBe(true);
    expect(hasCharter(s, 'p0', 'skyFerry')).toBe(false);
    expect(hasCharter(s, 'p0', 'gale')).toBe(false);
    expect(hasCharter(s, 'p1', 'granary')).toBe(false);
    expect(isFaceUp(s, '3,-1')).toBe(true);
    expect(tileAt(s, '3,-1')).toEqual(s.table.entities[zone(s, ids.island('3,-1'))[0]!]!.props);
    expect(isFaceUp(s, '2,0')).toBe(false);
    expect(tileAt(s, '9,9')).toBeNull();
    expect(s.table.zones[ids.frontier('3,-1')]!.entities).toEqual([]);
  });

  it('refills market slots it empties, from the top of the deck', () => {
    const fresh = match(4, 2);
    const [bought] = zone(fresh, ids.slot(2));
    const top = zone(fresh, ids.DECK).at(-1);
    const r = createScenarioMatch<CloudwrightsG>(cloudwrights, {
      id: 'refill',
      players: ['p0', 'p1'],
      seed: 4,
      setup: (d) => arrange(d, { cards: { p1: [bought!] } }),
    });
    expect(zone(r, ids.cards('p1'))).toEqual([bought]);
    expect(zone(r, ids.slot(2))).toEqual([top]);
    expect(zone(r, ids.DECK)).toHaveLength(25);
  });

  it('sets turn and phase', () => {
    expect(s.ctx.currentPlayer).toBe('p1');
    expect(s.ctx.phase).toBe('act');
  });

  it('a phase past setup turns clockwise, not along the opening snake', () => {
    const t = arranged({ phase: 'act', current: 'p1' }, ['p0', 'p1', 'p2']);
    let ctx = { ...t.ctx };
    const order = [ctx.currentPlayer];
    for (let i = 0; i < 6; i++) {
      ctx = { ...ctx, currentPlayer: snakeOrder.next(ctx), turn: ctx.turn + 1 };
      order.push(ctx.currentPlayer);
    }
    expect(order).toEqual(['p1', 'p2', 'p0', 'p1', 'p2', 'p0', 'p1']);
    expect(arranged({ phase: 'setup' }).ctx.turn).toBe(1);
  });

  it('pins tiles, flips and the banner', () => {
    const t = arranged({
      tiles: { '0,0': { kind: 'gold', face: 6 }, '2,0': { kind: 'crystal', face: 1 }, '1,1': 'faceUp' },
      flips: { p1: 2 },
      banner: 'p1',
    });
    expect(tileAt(t, '0,0')).toEqual({ kind: 'gold', face: 6 });
    expect(tileAt(t, '2,0')).toBeNull();
    expect(t.table.entities[zone(t, ids.frontier('2,0'))[0]!]!.props).toEqual({ kind: 'crystal', face: 1 });
    expect(isFaceUp(t, '1,1')).toBe(true);
    expect(t.g.flips).toEqual({ p0: 0, p1: 2 });
    expect(t.g.banner).toBe('p1');
    expect(pointsOf(t, 'p1')).toBe(2);
  });

  it('rejects unknown corners, edges, phases, players and tiles', () => {
    expect(() => arranged({ buildings: { 'c:a': { owner: 'p0', kind: 'camp' } } })).toThrow(/Unknown corner/);
    expect(() => arranged({ bridges: { 'e:a': 'p0' } })).toThrow(/Unknown edge/);
    expect(() => arranged({ phase: 'main' })).toThrow(/Unknown phase/);
    expect(() => arranged({ bridges: { [E[0]!]: 'p9' } })).toThrow(/Unknown player/);
    expect(() => arranged({ tiles: { '9,9': 'faceUp' } })).toThrow(/No face-down tile/);
    expect(() => arranged({ tiles: { '9,9': { kind: 'forest', face: 1 } } })).toThrow(/No tile/);
  });
});
