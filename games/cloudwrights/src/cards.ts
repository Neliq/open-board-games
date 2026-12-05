import type { Bag } from '@obg/components/resources';
import type { GameState, PlayerId } from '@obg/engine';
import { ids, type Resource } from './constants';
import type { CloudwrightsG } from './state';

export type CardKey =
  | 'skyFerry'
  | 'crystalLens'
  | 'granary'
  | 'tradeGuild'
  | 'stormWard'
  | 'prospector'
  | 'timberMill'
  | 'tailwind'
  | 'windfall'
  | 'gale'
  | 'expedition'
  | 'levy'
  | 'skyShrine'
  | 'greatBeacon';

export interface CardDef {
  key: CardKey;
  /** Charters stay with a permanent ability, events are played once, monuments score. */
  kind: 'charter' | 'event' | 'monument';
  cost: Bag<Resource>;
  /** Copies in the deck. */
  count: number;
  points?: number;
}

/** Props of a card entity (`type: 'card'`, id `card:<key>:<n>`). */
export interface CardProps {
  key: CardKey;
}

const card = (key: CardKey, kind: CardDef['kind'], count: number, cost: Bag<Resource>, points?: number): CardDef =>
  points === undefined ? { key, kind, cost, count } : { key, kind, cost, count, points };

/** The 30-card deck. */
export const CARDS: Record<CardKey, CardDef> = {
  skyFerry: card('skyFerry', 'charter', 2, { timber: 1, crystal: 1 }),
  crystalLens: card('crystalLens', 'charter', 2, { crystal: 2 }),
  granary: card('granary', 'charter', 2, { grain: 1, stone: 1, crystal: 1 }),
  tradeGuild: card('tradeGuild', 'charter', 2, { grain: 1, crystal: 2 }),
  stormWard: card('stormWard', 'charter', 1, { stone: 1, crystal: 1 }),
  prospector: card('prospector', 'charter', 2, { timber: 1, crystal: 1 }),
  timberMill: card('timberMill', 'charter', 1, { timber: 2, crystal: 1 }),
  tailwind: card('tailwind', 'event', 3, { grain: 1, crystal: 1 }),
  windfall: card('windfall', 'event', 3, { crystal: 1 }),
  gale: card('gale', 'event', 3, { crystal: 1 }),
  expedition: card('expedition', 'event', 2, { grain: 1, crystal: 1 }),
  levy: card('levy', 'event', 2, { crystal: 2 }),
  skyShrine: card('skyShrine', 'monument', 3, { crystal: 2, stone: 1, grain: 1 }, 1),
  greatBeacon: card('greatBeacon', 'monument', 2, { crystal: 3, stone: 2, gold: 1 }, 2),
};

/** Every card id, deck order before shuffling. */
export const CARD_IDS: string[] = Object.values(CARDS).flatMap((c) =>
  Array.from({ length: c.count }, (_, n) => `card:${c.key}:${n}`),
);

/** The key of a card entity (works on views too: hidden placeholders give null). */
export function cardKey(s: GameState<CloudwrightsG>, id: string): CardKey | null {
  const e = s.table.entities[id];
  return e?.type === 'card' ? (e.props as unknown as CardProps).key : null;
}

/** True when `p` holds a charter of that key. */
export function hasCharter(s: GameState<CloudwrightsG>, p: PlayerId, key: CardKey): boolean {
  if (CARDS[key].kind !== 'charter') return false;
  return (s.table.zones[ids.cards(p)]?.entities ?? []).some((id) => cardKey(s, id) === key);
}
