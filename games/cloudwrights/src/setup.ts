import { hexKey, neighbors } from '@obg/components/boards/hex';
import { EngineError, addEntity, addZone, createTable, moveEntities } from '@obg/engine';
import type { PlayerId, Rng, Table } from '@obg/engine';
import { CARD_IDS, type CardKey, type CardProps } from './cards';
import { BASE, MARKET_SIZE, TILE_COUNTS, TILE_KINDS, YIELD, ids, type TileKind } from './constants';
import { ARCHIPELAGO } from './map';
import type { CloudwrightsG, TileProps } from './state';

const CORE = ARCHIPELAGO.core;
const CORE_KEYS = new Set(CORE.map(hexKey));

/** Core-adjacent pairs, as indices into ARCHIPELAGO.core. */
const CORE_PAIRS: [number, number][] = CORE.flatMap((h, i) =>
  neighbors(h)
    .map((n) => CORE.findIndex((c) => hexKey(c) === hexKey(n)))
    .filter((j) => j > i)
    .map((j): [number, number] => [i, j]),
);

const MAX_SHUFFLES = 10_000;

/** Shuffles `items` until `ok` holds (gives up after MAX_SHUFFLES tries). */
function shuffleUntil<T>(rng: Rng, items: readonly T[], ok: (xs: T[]) => boolean): T[] {
  for (let i = 0; i < MAX_SHUFFLES; i++) {
    const xs = rng.shuffle(items);
    if (ok(xs)) return xs;
  }
  throw new EngineError(`No valid deal after ${MAX_SHUFFLES} shuffles`);
}

/** Kinds for the core (first 7: no gold, every base kind) followed by the frontier. */
function dealKinds(rng: Rng): TileKind[] {
  const nonGold = TILE_KINDS.filter((k) => k !== 'gold').flatMap((k) => Array<TileKind>(TILE_COUNTS[k]).fill(k));
  const deal = shuffleUntil(rng, nonGold, (xs) =>
    BASE.every((b) => xs.slice(0, CORE.length).some((k) => YIELD[k] === b)),
  );
  const frontier = rng.shuffle([...deal.slice(CORE.length), ...Array<TileKind>(TILE_COUNTS.gold).fill('gold')]);
  return [...deal.slice(0, CORE.length), ...frontier];
}

/** Faces in the same order: each 1–6 three or four times, no two adjacent core tiles alike. */
function dealFaces(rng: Rng, tiles: number): number[] {
  const faces = [1, 2, 3, 4, 5, 6];
  const extra = rng.shuffle(faces).slice(0, tiles - 3 * faces.length);
  const pool = [...faces, ...faces, ...faces, ...extra];
  return shuffleUntil(rng, pool, (xs) => CORE_PAIRS.every(([i, j]) => xs[i] !== xs[j]));
}

/** Per-turn counters at the start of a turn. */
export function freshTurn(): CloudwrightsG['turn'] {
  return { offers: 0, eventPlayed: false, ferryUsed: false, lensUsed: false, freeBridges: 0 };
}

export function setupCloudwrights(a: { players: PlayerId[]; rng: Rng }): { table: Table; g: CloudwrightsG } {
  const t = createTable();
  const hexes = [...ARCHIPELAGO.core, ...ARCHIPELAGO.frontier];
  const kinds = dealKinds(a.rng);
  const faces = dealFaces(a.rng, hexes.length);
  hexes.forEach((h, n) => {
    const k = hexKey(h);
    addZone(t, { id: ids.island(k), ordered: false, visibility: 'public' });
    const faceUp = CORE_KEYS.has(k);
    if (!faceUp) addZone(t, { id: ids.frontier(k), ordered: false, visibility: 'hidden' });
    const props: TileProps = { kind: kinds[n]!, face: faces[n]! };
    addEntity(t, { id: `tile:${n}`, type: 'tile', props: { ...props } }, faceUp ? ids.island(k) : ids.frontier(k));
  });

  addZone(t, { id: ids.DECK, ordered: true, visibility: 'hidden' });
  for (let i = 0; i < MARKET_SIZE; i++) addZone(t, { id: ids.slot(i), ordered: false, visibility: 'public' });
  addZone(t, { id: ids.DISCARD, ordered: true, visibility: 'public' });
  for (const p of a.players) addZone(t, { id: ids.cards(p), ordered: true, visibility: 'public' });
  for (const id of a.rng.shuffle(CARD_IDS)) {
    const props: CardProps = { key: id.split(':')[1] as CardKey };
    addEntity(t, { id, type: 'card', props: { ...props } }, ids.DECK);
  }
  // Deal from the top of the deck (the end of the zone) into the slots, left to right.
  for (let i = 0; i < MARKET_SIZE; i++) moveEntities(t, [t.zones[ids.DECK]!.entities.at(-1)!], ids.slot(i));

  return {
    table: t,
    g: {
      hands: Object.fromEntries(a.players.map((p) => [p, {}])),
      buildings: {},
      bridges: {},
      storm: null,
      dice: null,
      flips: Object.fromEntries(a.players.map((p) => [p, 0])),
      banner: null,
      offer: null,
      turn: freshTurn(),
    },
  };
}
