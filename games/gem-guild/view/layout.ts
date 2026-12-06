import type { GameState, PlayerId } from '@obg/engine';
import { hashSeed, mulberry32, type Vec3 } from '@obg/renderer';
import {
  GEMS,
  LEVELS,
  MARKET_SIZE,
  RESERVE_LIMIT,
  TOKENS,
  cardProps,
  ids,
  nobleProps,
  type CardProps,
  type Gem,
  type GemGuildG,
  type Level,
  type NobleProps,
  type Token,
  type TokenCounts,
} from '../src';

/** A development card lying flat: width (x), depth (z), thickness and corner radius. */
export const CARD = { w: 1, d: 1.4, t: 0.03, r: 0.07 } as const;
/** A square noble tile. */
export const NOBLE = { w: 0.95, t: 0.06 } as const;
/** A gem chip. */
export const CHIP = { r: 0.3, h: 0.075 } as const;
/** Top of the felt and the leather: every piece rests on it. */
export const SURFACE_Y = 0.02;
/** Cards in the player's area are a little smaller: they sit nearer the camera. */
export const AREA_SCALE = 0.8;
export const AREA_NOBLE_SCALE = 0.7;
/** Each bought card in a bonus pile sits this much nearer the camera, so its top band shows. */
export const PILE_DZ = 0.14;
/** Cards per pile the table bounds leave room for (more just reach further). */
export const MAX_PILE = 7;
/** Height of one card in a face-down deck pile. */
export const DECK_STEP = 0.008;

/** Where a piece rests: its centre, its turn about y, face up or down, and its size. */
export interface Pose {
  at: Vec3;
  yaw: number;
  faceUp: boolean;
  scale: number;
}

// The market: a deck column and four slots per level, level 1 in front, centred on x = 0.
const GAP = 0.18;
const DECK_GAP = 0.22;
const SLOT_PITCH = CARD.w + GAP;
const ROW_PITCH = CARD.d + 0.22;
const MARKET_SPAN = (MARKET_SIZE + 1) * CARD.w + MARKET_SIZE * GAP + DECK_GAP;
const DECK_X = -MARKET_SPAN / 2 + CARD.w / 2;
const SLOT0_X = DECK_X + SLOT_PITCH + DECK_GAP;
const NOBLE_PITCH = NOBLE.w + 0.17;

/** The market's extent on the table (deck column to the last slot, level 3 to level 1). */
export const MARKET = {
  x0: DECK_X - CARD.w / 2,
  x1: SLOT0_X + (MARKET_SIZE - 1) * SLOT_PITCH + CARD.w / 2,
  z0: -(LEVELS.length - 1) * ROW_PITCH - CARD.d / 2,
  z1: CARD.d / 2,
};

export function rowZ(level: Level): number {
  return -(level - 1) * ROW_PITCH;
}

export function slotPose(level: Level, slot: number): Pose {
  return { at: [SLOT0_X + slot * SLOT_PITCH, SURFACE_Y + CARD.t / 2, rowZ(level)], yaw: 0, faceUp: true, scale: 1 };
}

/** Centre of a deck pile's footprint, on the felt. */
export function deckBase(level: Level): Vec3 {
  return [DECK_X, SURFACE_Y, rowZ(level)];
}

/** The top card of a pile of `count` cards, face down (where a dealt card starts). */
export function deckTopPose(level: Level, count: number): Pose {
  const [x, y, z] = deckBase(level);
  return { at: [x, y + Math.max(0, count - 1) * DECK_STEP + CARD.t / 2, z], yaw: 0, faceUp: false, scale: 1 };
}

const NOBLES_Z = rowZ(3) - CARD.d / 2 - 0.32 - NOBLE.w / 2;

/** Noble `i` of the `n` still waiting in the row behind the market (the row stays centred). */
export function noblePose(i: number, n: number): Pose {
  return { at: [(i - (n - 1) / 2) * NOBLE_PITCH, SURFACE_Y + NOBLE.t / 2, NOBLES_Z], yaw: 0, faceUp: true, scale: 1 };
}

type XZ = readonly [number, number];

export type Orientation = 'landscape' | 'portrait';

/**
 * Where the supply and the current player's area go. Landscape spreads out sideways (supply in a
 * column right of the market, the area in one wide row in front); portrait stacks everything up
 * the screen (supply in a row under the market, the area in three rows below it).
 */
export interface Layout {
  orientation: Orientation;
  /** Supply stack centres (world x, z) in `TOKENS` order. */
  supply: readonly XZ[];
  area: {
    /** World position of the area group; everything below is relative to it. */
    origin: Vec3;
    /** Token stack centres in `TOKENS` order. */
    tokens: readonly XZ[];
    /** First card of each bonus pile in `GEMS` order; later cards step towards the camera. */
    piles: readonly XZ[];
    /** Reserved card centres. */
    reserve: readonly XZ[];
    /** First won noble; later ones step towards the camera. */
    nobles: XZ;
    /** The timber deck under the area (local x0, z0, x1, z1). */
    mat: readonly [number, number, number, number];
    /** Local x of the iron straps between the deck's panes (inner edges only); each slot sits in one pane. */
    panes: readonly number[];
  };
}

const AREA_CARD_D = CARD.d * AREA_SCALE;
const AREA_CARD_W = CARD.w * AREA_SCALE;
/** Width of one deck pane: a card with room either side, or one column of chips. */
export const PANE = AREA_CARD_W + 0.15;
const PILE_PITCH = PANE;

/**
 * Landscape: the area is one row of equal panes, left to right: three reserved cards, the five
 * bonus piles, two columns of chips (three stacks each) and the won nobles.
 */
export const LANDSCAPE: Layout = (() => {
  const supplyX = MARKET.x1 + 0.5 + CHIP.r;
  const originZ = MARKET.z1 + 0.6 + AREA_CARD_D / 2;
  // Pane `i`'s centre; the piles take panes 3–7, centred on the market.
  const col = (i: number) => (i - 5) * PANE;
  const COLS = RESERVE_LIMIT + GEMS.length + 3;
  const piles = GEMS.map((_, g): XZ => [col(RESERVE_LIMIT + g), 0]);
  const reserve = Array.from({ length: RESERVE_LIMIT }, (_, i): XZ => [col(i), 0]);
  const tokens = TOKENS.map((_, k): XZ => [col(RESERVE_LIMIT + GEMS.length + (k % 2)), (Math.floor(k / 2) - 1) * 0.72]);
  const nobles: XZ = [col(COLS - 1), -0.5];
  const edges = Array.from({ length: COLS + 1 }, (_, i) => col(i) - PANE / 2);
  return {
    orientation: 'landscape',
    supply: TOKENS.map((_, k): XZ => [supplyX, rowZ(2) + (k - (TOKENS.length - 1) / 2) * 0.8]),
    area: {
      origin: [0, 0, originZ],
      tokens,
      piles,
      reserve,
      nobles,
      mat: [edges[0]!, -AREA_CARD_D / 2 - 0.35, edges.at(-1)!, AREA_CARD_D / 2 + (MAX_PILE - 1) * PILE_DZ + 0.3],
      panes: edges.slice(1, -1),
    },
  };
})();

export const PORTRAIT: Layout = (() => {
  const supplyZ = MARKET.z1 + 0.32 + CHIP.r;
  const originZ = supplyZ + CHIP.r + 0.75 + CHIP.r;
  const pilesZ = CHIP.r + 0.35 + AREA_CARD_D / 2;
  const reserveZ = pilesZ + AREA_CARD_D / 2 + (MAX_PILE - 1) * PILE_DZ + 0.3 + AREA_CARD_D / 2;
  const pileX = (g: number) => (g - (GEMS.length - 1) / 2) * PILE_PITCH;
  // Reserved cards and the nobles share the piles' panes, a row nearer the camera.
  const reserve = Array.from({ length: RESERVE_LIMIT }, (_, i): XZ => [pileX(i), reserveZ]);
  const matX: [number, number] = [MARKET.x0 + 0.1, MARKET.x1 - 0.1];
  return {
    orientation: 'portrait',
    supply: TOKENS.map((_, k): XZ => [(k - (TOKENS.length - 1) / 2) * 0.9, supplyZ]),
    area: {
      origin: [0, 0, originZ],
      tokens: TOKENS.map((_, k): XZ => [(k - (TOKENS.length - 1) / 2) * 0.85, 0]),
      piles: GEMS.map((_, g): XZ => [pileX(g), pilesZ]),
      reserve,
      nobles: [pileX(RESERVE_LIMIT), reserveZ - 0.35],
      mat: [matX[0], -CHIP.r - 0.3, matX[1], reserveZ + AREA_CARD_D / 2 + 0.3],
      panes: Array.from({ length: GEMS.length + 1 }, (_, g) => pileX(g) - PILE_PITCH / 2).filter((x) => x > matX[0] + 0.1 && x < matX[1] - 0.1),
    },
  };
})();

export function layoutFor(o: Orientation): Layout {
  return o === 'portrait' ? PORTRAIT : LANDSCAPE;
}

/** A stack's `i`-th chip (0 = bottom): a little off-centre and turned, the same every time. */
export function chipPose(x: number, z: number, i: number, seed: string): { at: Vec3; yaw: number } {
  const rng = mulberry32(hashSeed(`${seed}:${i}`));
  return { at: [x + (rng() - 0.5) * 0.05, SURFACE_Y + CHIP.h * (i + 0.5), z + (rng() - 0.5) * 0.05], yaw: rng() * Math.PI * 2 };
}

/** Chip `i` of the supply stack of `t` (world). */
export function supplyChip(l: Layout, t: Token, i: number): { at: Vec3; yaw: number } {
  const [x, z] = l.supply[TOKENS.indexOf(t)]!;
  return chipPose(x, z, i, `supply:${t}`);
}

/** Chip `i` of the current player's stack of `t` (area-local). */
export function areaChip(l: Layout, t: Token, i: number): { at: Vec3; yaw: number } {
  const [x, z] = l.area.tokens[TOKENS.indexOf(t)]!;
  return chipPose(x, z, i, `tokens:${t}`);
}

/** Card `index` of the bonus pile of `gem` (area-local). */
export function pilePose(l: Layout, gem: Gem, index: number): Pose {
  const [x, z] = l.area.piles[GEMS.indexOf(gem)]!;
  const rng = mulberry32(hashSeed(`pile:${gem}:${index}`));
  return {
    at: [x + (rng() - 0.5) * 0.04, SURFACE_Y + CARD.t * AREA_SCALE * (index + 0.5), z + index * PILE_DZ],
    yaw: (rng() - 0.5) * 0.06,
    faceUp: true,
    scale: AREA_SCALE,
  };
}

/** Reserved card `index` (area-local), face up only for its owner. */
export function reservePose(l: Layout, index: number, faceUp: boolean): Pose {
  const [x, z] = l.area.reserve[index] ?? l.area.reserve.at(-1)!;
  return { at: [x, SURFACE_Y + (CARD.t * AREA_SCALE) / 2, z], yaw: 0, faceUp, scale: AREA_SCALE };
}

/** Won noble `index` (area-local): a small fanned stack. */
export function wonNoblePose(l: Layout, index: number): Pose {
  const [x, z] = l.area.nobles;
  const t = NOBLE.t * AREA_NOBLE_SCALE;
  return { at: [x, SURFACE_Y + t * (index + 0.5), z + index * 0.22], yaw: 0, faceUp: true, scale: AREA_NOBLE_SCALE };
}

/** An area-local point in world space (the area group never turns or scales). */
export function toWorld(l: Layout, p: Vec3): Vec3 {
  const [ox, oy, oz] = l.area.origin;
  return [p[0] + ox, p[1] + oy, p[2] + oz];
}

/** A world point in the area group's space. */
export function toArea(l: Layout, p: Vec3): Vec3 {
  const [ox, oy, oz] = l.area.origin;
  return [p[0] - ox, p[1] - oy, p[2] - oz];
}

export interface MarketCard {
  id: string;
  level: Level;
  slot: number;
  props: CardProps;
}
export interface AreaCard {
  id: string;
  props: CardProps;
}
export interface ReservedCard {
  /** A card id, or the `hidden:` placeholder of a card the viewer may not see. */
  id: string;
  props: CardProps | null;
}
export interface NobleTile {
  id: string;
  props: NobleProps;
}

/** Everything the scene draws, read from a (possibly redacted) view. */
export interface TableContents {
  market: MarketCard[];
  /** Cards left per deck. */
  decks: Record<Level, number>;
  /** Nobles still waiting, in row order. */
  nobles: NobleTile[];
  supply: TokenCounts;
  /** Whose area is shown: the player to move. */
  player: PlayerId;
  tokens: TokenCounts;
  /** Bought cards per bonus colour, bottom first. */
  piles: Record<Gem, AreaCard[]>;
  reserve: ReservedCard[];
  won: NobleTile[];
}

const NO_TOKENS: TokenCounts = { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };

function zoneIds(view: GameState<GemGuildG>, zone: string): string[] {
  return view.table.zones[zone]?.entities ?? [];
}

/** A card's props, or null where this view hides the card (a `hidden:` placeholder). */
export function cardOf(view: GameState<GemGuildG>, id: string): CardProps | null {
  return view.table.entities[id]?.type === 'card' ? cardProps(view, id) : null;
}

function nobleTiles(view: GameState<GemGuildG>, zone: string): NobleTile[] {
  return zoneIds(view, zone).map((id) => ({ id, props: nobleProps(view, id) }));
}

export function readTable(view: GameState<GemGuildG>): TableContents {
  const player = view.ctx.currentPlayer;
  const market: MarketCard[] = [];
  for (const level of LEVELS) {
    for (let slot = 0; slot < MARKET_SIZE; slot++) {
      const id = zoneIds(view, ids.slot(level, slot))[0];
      const props = id ? cardOf(view, id) : null;
      if (id && props) market.push({ id, level, slot, props });
    }
  }
  const piles = Object.fromEntries(GEMS.map((g) => [g, [] as AreaCard[]])) as Record<Gem, AreaCard[]>;
  for (const id of zoneIds(view, ids.tableau(player))) {
    const props = cardOf(view, id);
    if (props) piles[props.bonus].push({ id, props });
  }
  return {
    market,
    decks: { 1: zoneIds(view, ids.deck(1)).length, 2: zoneIds(view, ids.deck(2)).length, 3: zoneIds(view, ids.deck(3)).length },
    nobles: nobleTiles(view, ids.NOBLES),
    supply: view.g.supply,
    player,
    tokens: view.g.tokens[player] ?? NO_TOKENS,
    piles,
    reserve: zoneIds(view, ids.reserve(player)).map((id) => ({ id, props: cardOf(view, id) })),
    won: nobleTiles(view, ids.noblesOf(player)),
  };
}

/** Rest poses of every card and noble the scene draws: `world` ones and `area`-local ones. */
export function restPoses(c: TableContents, l: Layout): { world: Map<string, Pose>; area: Map<string, Pose> } {
  const world = new Map<string, Pose>();
  const area = new Map<string, Pose>();
  for (const m of c.market) world.set(m.id, slotPose(m.level, m.slot));
  c.nobles.forEach((n, i) => world.set(n.id, noblePose(i, c.nobles.length)));
  for (const g of GEMS) c.piles[g].forEach((card, i) => area.set(card.id, pilePose(l, g, i)));
  c.reserve.forEach((r, i) => area.set(r.id, reservePose(l, i, r.props !== null)));
  c.won.forEach((n, i) => area.set(n.id, wonNoblePose(l, i)));
  return { world, area };
}

/** World-space bounds of everything on the table (any number of nobles, full piles and stacks). */
export function tableBounds(l: Layout): { min: Vec3; max: Vec3 } {
  const xs: number[] = [MARKET.x0, MARKET.x1];
  const zs: number[] = [MARKET.z0, MARKET.z1];
  const nobleEnds = [noblePose(0, LEVELS.length + 2), noblePose(LEVELS.length + 1, LEVELS.length + 2)];
  for (const n of nobleEnds) {
    xs.push(n.at[0] - NOBLE.w / 2, n.at[0] + NOBLE.w / 2);
    zs.push(n.at[2] - NOBLE.w / 2);
  }
  for (const [x, z] of l.supply) {
    xs.push(x - CHIP.r, x + CHIP.r);
    zs.push(z - CHIP.r, z + CHIP.r);
  }
  const [mx0, mz0, mx1, mz1] = l.area.mat;
  const [ox, , oz] = l.area.origin;
  xs.push(ox + mx0, ox + mx1);
  zs.push(oz + mz0, oz + mz1);
  return {
    min: [Math.min(...xs), 0, Math.min(...zs)],
    max: [Math.max(...xs), 0.6, Math.max(...zs)],
  };
}
