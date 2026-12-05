import { describe, expect, it } from 'vitest';
import { createMatch } from '@obg/engine';
import { GEMS, LEVELS, MARKET_SIZE, RESERVE_LIMIT, TOKENS, gemGuild, ids, type GemGuildG } from '../../src';
import {
  AREA_NOBLE_SCALE,
  AREA_SCALE,
  CARD,
  CHIP,
  LANDSCAPE,
  MAX_PILE,
  NOBLE,
  PORTRAIT,
  SURFACE_Y,
  areaChip,
  deckBase,
  noblePose,
  pilePose,
  readTable,
  reservePose,
  restPoses,
  slotPose,
  supplyChip,
  tableBounds,
  toWorld,
  wonNoblePose,
  type Layout,
} from '../layout';
import { own, table } from './fixtures';

type Rect = { name: string; x0: number; z0: number; x1: number; z1: number };
const rect = (name: string, [x, , z]: readonly number[], w: number, d: number): Rect => ({ name, x0: x! - w / 2, z0: z! - d / 2, x1: x! + w / 2, z1: z! + d / 2 });
const span = (name: string, a: Rect, b: Rect): Rect => ({ name, x0: Math.min(a.x0, b.x0), z0: Math.min(a.z0, b.z0), x1: Math.max(a.x1, b.x1), z1: Math.max(a.z1, b.z1) });
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;

/** The footprint of every spot on the table: each slot, deck, noble, pile, stack and reserve place (world). */
function footprints(l: Layout): Rect[] {
  const out: Rect[] = [];
  for (const level of LEVELS) {
    out.push(rect(`deck:${level}`, deckBase(level), CARD.w, CARD.d));
    for (let i = 0; i < MARKET_SIZE; i++) out.push(rect(`slot:${level}:${i}`, slotPose(level, i).at, CARD.w, CARD.d));
  }
  for (let i = 0; i < 5; i++) out.push(rect(`noble:${i}`, noblePose(i, 5).at, NOBLE.w, NOBLE.w));
  for (const t of TOKENS) {
    out.push(rect(`supply:${t}`, supplyChip(l, t, 0).at, 2 * CHIP.r, 2 * CHIP.r));
    out.push(rect(`tokens:${t}`, toWorld(l, areaChip(l, t, 0).at), 2 * CHIP.r, 2 * CHIP.r));
  }
  const w = CARD.w * AREA_SCALE;
  const d = CARD.d * AREA_SCALE;
  for (const g of GEMS) {
    out.push(span(`pile:${g}`, rect('', toWorld(l, pilePose(l, g, 0).at), w, d), rect('', toWorld(l, pilePose(l, g, MAX_PILE - 1).at), w, d)));
  }
  for (let i = 0; i < RESERVE_LIMIT; i++) out.push(rect(`reserve:${i}`, toWorld(l, reservePose(l, i, true).at), w, d));
  const n = NOBLE.w * AREA_NOBLE_SCALE;
  out.push(span('won', rect('', toWorld(l, wonNoblePose(l, 0).at), n, n), rect('', toWorld(l, wonNoblePose(l, 2).at), n, n)));
  return out;
}

describe.each([
  ['landscape', LANDSCAPE],
  ['portrait', PORTRAIT],
] as const)('%s layout', (_, l) => {
  it('gives every spot its own place: no two footprints overlap', () => {
    const spots = footprints(l);
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        expect(overlap(spots[i]!, spots[j]!), `${spots[i]!.name} / ${spots[j]!.name}`).toBe(false);
      }
    }
  });

  it('keeps every spot inside the table bounds', () => {
    const { min, max } = tableBounds(l);
    for (const r of footprints(l)) {
      expect(r.x0, r.name).toBeGreaterThanOrEqual(min[0] - 1e-9);
      expect(r.x1, r.name).toBeLessThanOrEqual(max[0] + 1e-9);
      expect(r.z0, r.name).toBeGreaterThanOrEqual(min[2] - 1e-9);
      expect(r.z1, r.name).toBeLessThanOrEqual(max[2] + 1e-9);
    }
  });

  it('stacks chips one chip high at a time, the same way every time', () => {
    for (const t of TOKENS) {
      const a = supplyChip(l, t, 0);
      const b = supplyChip(l, t, 1);
      expect(a.at[1]).toBeCloseTo(SURFACE_Y + CHIP.h / 2);
      expect(b.at[1] - a.at[1]).toBeCloseTo(CHIP.h);
      expect(supplyChip(l, t, 1)).toEqual(b);
      expect(Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2])).toBeLessThan(0.1);
    }
  });

  it('steps each bought card of a pile towards the camera and up, so its top band shows', () => {
    for (const g of GEMS) {
      const a = pilePose(l, g, 0);
      const b = pilePose(l, g, 1);
      expect(b.at[2]).toBeGreaterThan(a.at[2]);
      expect(b.at[1]).toBeGreaterThan(a.at[1]);
      expect(a.scale).toBe(AREA_SCALE);
    }
  });
});

describe('market and nobles', () => {
  it('puts level 1 in front (nearest the camera) and the nobles behind level 3', () => {
    expect(slotPose(1, 0).at[2]).toBeGreaterThan(slotPose(2, 0).at[2]);
    expect(slotPose(2, 0).at[2]).toBeGreaterThan(slotPose(3, 0).at[2]);
    expect(noblePose(0, 3).at[2]).toBeLessThan(slotPose(3, 0).at[2] - CARD.d / 2);
    for (const level of LEVELS) expect(deckBase(level)[0]).toBeLessThan(slotPose(level, 0).at[0]);
  });

  it('keeps the noble row centred however many are left', () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const xs = Array.from({ length: n }, (_, i) => noblePose(i, n).at[0]);
      expect(xs.reduce((a, b) => a + b, 0) / n).toBeCloseTo(0);
    }
  });
});

describe('readTable and restPoses', () => {
  it.each([2, 3, 4])('reads a fresh %i-player table: 12 face-up cards, the decks, players + 1 nobles', (n) => {
    const players = ['p0', 'p1', 'p2', 'p3'].slice(0, n);
    const view = own(createMatch<GemGuildG>(gemGuild, { players, seed: 9 }));
    const c = readTable(view);
    expect(c.market).toHaveLength(12);
    expect(c.decks).toEqual({ 1: 36, 2: 26, 3: 16 });
    expect(c.nobles).toHaveLength(n + 1);
    expect(c.player).toBe('p0');
    expect(c.supply).toEqual(view.g.supply);
    const { world, area } = restPoses(c, LANDSCAPE);
    expect(world.size).toBe(12 + n + 1);
    expect(area.size).toBe(0);
    const at = [...world.values()].map((p) => p.at.join(','));
    expect(new Set(at).size).toBe(at.length);
  });

  it("reads the mover's area: piles by bonus, reserved cards (backs for others) and visiting nobles", () => {
    const s = table({
      tableau: { p0: ['card:1:0', 'card:1:5', 'card:1:2'] },
      reserve: { p0: ['card:3:0', 'card:2:4'] },
      visited: { p0: ['noble:9'] },
      tokens: { p0: { red: 2, gold: 1 } },
    });
    const c = readTable(own(s));
    expect(c.piles.white.map((x) => x.id)).toEqual(['card:1:0', 'card:1:5']);
    expect(c.piles.green.map((x) => x.id)).toEqual(['card:1:2']);
    expect(c.reserve.map((r) => r.id)).toEqual(['card:3:0', 'card:2:4']);
    expect(c.won.map((n) => n.id)).toEqual(['noble:9']);
    expect(c.tokens).toMatchObject({ red: 2, gold: 1 });
    const spectator = readTable(gemGuild.playerView!(s, 'spectator'));
    expect(spectator.reserve).toEqual([
      { id: `hidden:${ids.reserve('p0')}:0`, props: null },
      { id: `hidden:${ids.reserve('p0')}:1`, props: null },
    ]);
    const poses = restPoses(spectator, PORTRAIT);
    expect(poses.area.get(`hidden:${ids.reserve('p0')}:0`)?.faceUp).toBe(false);
    expect(restPoses(c, PORTRAIT).area.get('card:3:0')?.faceUp).toBe(true);
    expect(poses.area.get('card:1:5')).toEqual(pilePose(PORTRAIT, 'white', 1));
  });
});
