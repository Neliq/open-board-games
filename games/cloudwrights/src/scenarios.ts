import type { CornerId, EdgeId, HexKey } from '@obg/components/boards/hex';
import type { Bag } from '@obg/components/resources';
import { EngineError, moveEntities } from '@obg/engine';
import type { GameState, PlayerId, Scenario } from '@obg/engine';
import { MARKET_SIZE, ids, type Resource, type TileKind } from './constants';
import { cloudwrights } from './definition';
import { BOARD } from './map';
import type { Building, CloudwrightsG, TileProps } from './state';

export const SCENARIO_PLAYERS = ['p0', 'p1'] as const;

export interface Arrangement {
  /** Resources each listed player holds (replacing what they had). */
  hands?: Partial<Record<PlayerId, Bag<Resource>>>;
  /** Buildings added to the board. */
  buildings?: Record<CornerId, Building>;
  /** Bridges added to the board. */
  bridges?: Record<EdgeId, PlayerId>;
  /** Frontier tiles turned face up (credited to nobody). */
  flipped?: HexKey[];
  /** Per hex: a new kind and face for its tile (face up or down), or 'faceUp' to flip it (credited to nobody). */
  tiles?: Partial<Record<HexKey, { kind: TileKind; face: number } | 'faceUp'>>;
  /** Tiles each listed player has flipped. */
  flips?: Partial<Record<PlayerId, number>>;
  banner?: PlayerId | null;
  /** Cards each player holds, pulled from wherever they lie; emptied market slots are dealt again. */
  cards?: Partial<Record<PlayerId, string[]>>;
  /** Face-up cards for the first slots, in order, pulled from wherever they lie; a card already there goes under the deck. */
  market?: string[];
  storm?: HexKey | null;
  dice?: [number, number] | null;
  /** Whose turn it is; the turn order continues from here. */
  current?: PlayerId;
  /** A phase other than 'setup' also moves the turn counter past the opening snake. */
  phase?: string;
}

function tileId(t: GameState<CloudwrightsG>['table'], k: HexKey): string {
  const id = t.zones[ids.island(k)]?.entities[0] ?? t.zones[ids.frontier(k)]?.entities[0];
  if (id === undefined) throw new EngineError(`No tile at ${k}`);
  return id;
}

/** Rearranges a freshly set-up Cloudwrights state (call from a Scenario `setup`). */
export function arrange(draft: GameState<CloudwrightsG>, a: Arrangement): void {
  const t = draft.table;
  const g = draft.g;
  const known = (p: PlayerId) => {
    if (!draft.ctx.players.includes(p)) throw new EngineError(`Unknown player: ${p}`);
  };
  for (const [p, hand] of Object.entries(a.hands ?? {})) {
    known(p);
    g.hands[p] = { ...hand };
  }
  for (const [c, b] of Object.entries(a.buildings ?? {})) {
    if (!BOARD.corners[c]) throw new EngineError(`Unknown corner: ${c}`);
    known(b.owner);
    g.buildings[c] = { ...b };
  }
  for (const [e, p] of Object.entries(a.bridges ?? {})) {
    if (!BOARD.edges[e]) throw new EngineError(`Unknown edge: ${e}`);
    known(p);
    g.bridges[e] = p;
  }

  const flip = (k: HexKey) => {
    const tile = t.zones[ids.frontier(k)]?.entities[0];
    if (tile === undefined) throw new EngineError(`No face-down tile at ${k}`);
    moveEntities(t, [tile], ids.island(k));
  };
  for (const k of a.flipped ?? []) flip(k);
  for (const [k, tile] of Object.entries(a.tiles ?? {})) {
    if (tile === 'faceUp') flip(k);
    else if (tile) t.entities[tileId(t, k)]!.props = { kind: tile.kind, face: tile.face } satisfies TileProps;
  }
  for (const [p, n] of Object.entries(a.flips ?? {})) {
    known(p);
    g.flips[p] = n ?? 0;
  }
  if (a.banner !== undefined) {
    if (a.banner !== null) known(a.banner);
    g.banner = a.banner;
  }

  (a.market ?? []).forEach((card, i) => {
    for (const old of [...t.zones[ids.slot(i)]!.entities]) if (old !== card) moveEntities(t, [old], ids.DECK, 'bottom');
    moveEntities(t, [card], ids.slot(i));
  });
  for (const [p, cards] of Object.entries(a.cards ?? {})) moveEntities(t, cards ?? [], ids.cards(p));
  for (let i = 0; i < MARKET_SIZE; i++) {
    const top = t.zones[ids.DECK]!.entities.at(-1);
    if (t.zones[ids.slot(i)]!.entities.length === 0 && top !== undefined) moveEntities(t, [top], ids.slot(i));
  }

  if (a.storm !== undefined) g.storm = a.storm;
  if (a.dice !== undefined) g.dice = a.dice;
  if (a.current !== undefined) {
    known(a.current);
    draft.ctx.currentPlayer = a.current;
  }
  if (a.phase !== undefined) {
    if (!Object.hasOwn(cloudwrights.phases ?? {}, a.phase)) throw new EngineError(`Unknown phase: ${a.phase}`);
    draft.ctx.phase = a.phase;
    // Past the opening snake, so the turn order runs clockwise from here.
    if (a.phase !== 'setup') draft.ctx.turn = Math.max(draft.ctx.turn, 2 * draft.ctx.players.length + 1);
  }
}

export type CloudwrightsScenarioId =
  | 'setup'
  | 'production'
  | 'nudge'
  | 'storm'
  | 'explore'
  | 'trade'
  | 'market'
  | 'levy'
  | 'hold-limit'
  | 'winning';

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
const corner = (...hexes: HexKey[]): CornerId => Object.keys(BOARD.corners).find((c) => sameSet(BOARD.corners[c]!.hexes, hexes))!;
const edge = (a: HexKey, b: HexKey): EdgeId => Object.keys(BOARD.edges).find((e) => sameSet(BOARD.edges[e]!.hexes, [a, b]))!;

// Fixed core tiles, so the captions hold whatever the seed deals.
const CORE_TILES: Arrangement['tiles'] = {
  '0,0': { kind: 'forest', face: 3 },
  '1,0': { kind: 'quarry', face: 4 },
  '1,-1': { kind: 'fields', face: 5 },
  '0,-1': { kind: 'crystal', face: 2 },
  '-1,0': { kind: 'forest', face: 6 },
  '-1,1': { kind: 'fields', face: 1 },
  '0,1': { kind: 'quarry', face: 5 },
};
// p0: a camp on forest 3, quarry 4 and fields 5, and a village on fields 5 and crystal 2.
// p1: camps on forest 3, fields 1, quarry 5 and on forest 3, crystal 2, forest 6.
const EAST = corner('0,0', '1,0', '1,-1');
const NORTH = corner('1,-1', '0,-1', '1,-2');
const SOUTH = corner('0,0', '-1,1', '0,1');
const WEST = corner('0,0', '0,-1', '-1,0');
const EAST_BRIDGE = edge('1,0', '1,-1');
const NORTH_BRIDGE = edge('1,-1', '1,-2');
const SOUTH_BRIDGE = edge('-1,1', '0,1');
const WEST_BRIDGE = edge('0,-1', '-1,0');

const board: Arrangement = {
  tiles: CORE_TILES,
  buildings: {
    [EAST]: { owner: 'p0', kind: 'camp' },
    [NORTH]: { owner: 'p0', kind: 'village' },
    [SOUTH]: { owner: 'p1', kind: 'camp' },
    [WEST]: { owner: 'p1', kind: 'camp' },
  },
  bridges: { [EAST_BRIDGE]: 'p0', [NORTH_BRIDGE]: 'p0', [SOUTH_BRIDGE]: 'p1', [WEST_BRIDGE]: 'p1' },
};

const players = [...SCENARIO_PLAYERS];
type Step = NonNullable<Scenario<CloudwrightsG>['script']>[number];

/** A p0 turn on the base board, in the act phase after a quiet roll unless `a` says otherwise. */
const sc = (id: CloudwrightsScenarioId, a: Arrangement, script: Step[]): Scenario<CloudwrightsG> => ({
  id,
  players,
  setup: (draft) => arrange(draft, { ...board, current: 'p0', phase: 'act', dice: [2, 3], ...a }),
  script,
});
const step = (player: PlayerId, move: string, payload: object = {}): Step => ({ player, move, payload });

export const cloudwrightsScenarios: Record<CloudwrightsScenarioId, Scenario<CloudwrightsG>> = {
  // Opening snake: p0, p1, p1, p0. Each second camp collects 1 from each face-up tile it touches.
  setup: {
    id: 'setup',
    players,
    setup: (draft) => arrange(draft, { tiles: CORE_TILES, current: 'p0' }),
    script: [
      step('p0', 'place', { corner: EAST, edge: EAST_BRIDGE }),
      step('p1', 'place', { corner: SOUTH, edge: SOUTH_BRIDGE }),
      step('p1', 'place', { corner: WEST, edge: WEST_BRIDGE }),
      step('p0', 'place', { corner: NORTH, edge: NORTH_BRIDGE }),
    ],
  },
  // 3 and 5: p0's camp takes 1 timber and 1 grain, the village 2 grain. p1's camp on 3 and 5 gets nothing.
  production: sc('production', { phase: 'nudge', dice: [3, 5] }, [step('p0', 'produce')]),
  // 6 and 4 pay p0 only 1 stone; a gold nudges the 6 down to 5, which adds 3 grain.
  nudge: sc('nudge', { phase: 'nudge', dice: [6, 4], hands: { p0: { gold: 1 } } }, [
    step('p0', 'nudge', { die: 0, delta: -1 }),
    step('p0', 'produce'),
  ]),
  // A double 5 pays once, then p0 sends the storm onto the forest only p1's camp touches.
  storm: sc('storm', { phase: 'nudge', dice: [5, 5] }, [step('p0', 'produce'), step('p0', 'moveStorm', { hex: '-1,0' })]),
  // A bridge onto a face-down gold vein flips it for 1 gold; it is p0's third flip, so the banner follows.
  explore: sc(
    'explore',
    { hands: { p0: { timber: 1, stone: 1 } }, flips: { p0: 2 }, tiles: { ...CORE_TILES, '2,-1': { kind: 'gold', face: 6 } } },
    [step('p0', 'build', { kind: 'bridge', at: edge('1,0', '2,-1') })],
  ),
  // p0 offers 1 timber for 1 grain; p1 accepts and p0 picks them.
  trade: sc('trade', { hands: { p0: { timber: 2 }, p1: { grain: 2 } } }, [
    step('p0', 'offer', { give: { timber: 1 }, want: { grain: 1 }, to: 'p1' }),
    step('p1', 'answer', { accept: true }),
    step('p0', 'pickPartner', { partner: 'p1' }),
  ]),
  // Sky Shrine costs 2 crystal, 1 stone, 1 grain: p0 pays a gold for the missing crystal and the slot refills.
  market: sc('market', { market: ['card:skyShrine:0'], hands: { p0: { crystal: 1, stone: 1, grain: 1, gold: 1 } } }, [
    step('p0', 'buyCard', { card: 'card:skyShrine:0' }),
  ]),
  // p0 plays Levy; p1 chooses to give 1 stone.
  levy: sc('levy', { cards: { p0: ['card:levy:0'] }, hands: { p1: { stone: 2, timber: 1 } } }, [
    step('p0', 'playEvent', { card: 'card:levy:0' }),
    step('p1', 'levyGive', { resource: 'stone' }),
  ]),
  // p0 holds 12 and returns 1 timber and 1 grain to end the turn on 10.
  'hold-limit': sc('hold-limit', { hands: { p0: { timber: 4, grain: 4, stone: 2, crystal: 2 } } }, [
    step('p0', 'endTurn', { discard: { timber: 1, grain: 1 } }),
  ]),
  // p0 has 11 points (camp 1, village 2, banner 2, monuments 6) and upgrades the camp: 12 wins.
  winning: sc(
    'winning',
    {
      hands: { p0: { stone: 2, grain: 2, crystal: 1 } },
      cards: { p0: ['card:greatBeacon:0', 'card:greatBeacon:1', 'card:skyShrine:0', 'card:skyShrine:1'] },
      flips: { p0: 3 },
      banner: 'p0',
    },
    [step('p0', 'build', { kind: 'village', at: EAST })],
  ),
};
