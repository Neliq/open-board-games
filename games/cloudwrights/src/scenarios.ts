import type { CornerId, EdgeId, HexKey } from '@obg/components/boards/hex';
import type { Bag } from '@obg/components/resources';
import { EngineError, moveEntities } from '@obg/engine';
import type { GameState, PlayerId } from '@obg/engine';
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
