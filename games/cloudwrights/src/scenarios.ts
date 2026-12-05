import type { CornerId, EdgeId, HexKey } from '@obg/components/boards/hex';
import type { Bag } from '@obg/components/resources';
import { EngineError, moveEntities } from '@obg/engine';
import type { GameState, PlayerId } from '@obg/engine';
import { MARKET_SIZE, ids, type Resource } from './constants';
import type { Building, CloudwrightsG } from './state';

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
  /** Cards each player holds, pulled from wherever they lie; emptied market slots are dealt again. */
  cards?: Partial<Record<PlayerId, string[]>>;
  storm?: HexKey | null;
  dice?: [number, number] | null;
  /** Whose turn it is; the turn order continues from here. */
  current?: PlayerId;
  phase?: string;
}

/** Rearranges a freshly set-up Cloudwrights state (call from a Scenario `setup`). */
export function arrange(draft: GameState<CloudwrightsG>, a: Arrangement): void {
  const t = draft.table;
  const g = draft.g;
  for (const [p, hand] of Object.entries(a.hands ?? {})) g.hands[p] = { ...hand };
  Object.assign(g.buildings, a.buildings);
  Object.assign(g.bridges, a.bridges);

  for (const k of a.flipped ?? []) {
    const tile = t.zones[ids.frontier(k)]?.entities[0];
    if (tile === undefined) throw new EngineError(`No face-down tile at ${k}`);
    moveEntities(t, [tile], ids.island(k));
  }

  for (const [p, cards] of Object.entries(a.cards ?? {})) moveEntities(t, cards ?? [], ids.cards(p));
  for (let i = 0; i < MARKET_SIZE; i++) {
    const top = t.zones[ids.DECK]!.entities.at(-1);
    if (t.zones[ids.slot(i)]!.entities.length === 0 && top !== undefined) moveEntities(t, [top], ids.slot(i));
  }

  if (a.storm !== undefined) g.storm = a.storm;
  if (a.dice !== undefined) g.dice = a.dice;
  if (a.current !== undefined) {
    if (!draft.ctx.players.includes(a.current)) throw new EngineError(`Unknown player: ${a.current}`);
    draft.ctx.currentPlayer = a.current;
  }
  if (a.phase !== undefined) draft.ctx.phase = a.phase;
}
