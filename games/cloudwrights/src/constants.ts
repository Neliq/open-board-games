import type { HexKey } from '@obg/components/boards/hex';
import type { Bag } from '@obg/components/resources';
import type { PlayerId } from '@obg/engine';

/** All resources; gold is the wild one when paying build and card costs. */
export const RESOURCES = ['timber', 'grain', 'stone', 'crystal', 'gold'] as const;
export type Resource = (typeof RESOURCES)[number];
/** The four base resources (everything but gold). */
export const BASE = ['timber', 'grain', 'stone', 'crystal'] as const;
export type Base = (typeof BASE)[number];

export const TILE_KINDS = ['forest', 'fields', 'quarry', 'crystal', 'gold'] as const;
export type TileKind = (typeof TILE_KINDS)[number];

/** What each island tile produces. */
export const YIELD: Record<TileKind, Resource> = {
  forest: 'timber',
  fields: 'grain',
  quarry: 'stone',
  crystal: 'crystal',
  gold: 'gold',
};
export const TILE_COUNTS: Record<TileKind, number> = { forest: 5, fields: 5, quarry: 5, crystal: 4, gold: 2 };

export const COSTS: { bridge: Bag<Resource>; camp: Bag<Resource>; village: Bag<Resource> } = {
  bridge: { timber: 1, stone: 1 },
  camp: { timber: 2, grain: 1 },
  village: { stone: 2, grain: 2, crystal: 1 },
};
/** Pieces each player owns. */
export const PIECES = { bridge: 13, camp: 5, village: 4 };

export const WIN_POINTS = 12;
/** Resources a player may keep at the end of their turn (gold counts). */
export const HOLD_LIMIT = 10;
/** The hold limit with a Granary. */
export const GRANARY_LIMIT = 14;
export const MAX_OFFERS = 3;
/** Flips needed to take the Pathfinder banner. */
export const BANNER_MIN = 3;
export const BANNER_POINTS = 2;
/** Trading post: this many of one non-gold resource for 1 of any. */
export const BANK_RATE = 3;
/** The trading post rate with a Trade Guild. */
export const GUILD_RATE = 2;
export const MARKET_SIZE = 4;

export const ids = {
  /** A face-up island tile (public; empty while the tile is face down). */
  island: (k: HexKey) => `island:${k}`,
  /** A face-down frontier tile (hidden); flipping moves the tile to its island zone. */
  frontier: (k: HexKey) => `frontier:${k}`,
  /** The face-down draw pile (hidden, ordered). */
  DECK: 'deck' as const,
  /** One face-up market slot (holds 0 or 1 card). */
  slot: (i: number) => `market:${i}`,
  /** A player's charters, waiting events and monuments (public). */
  cards: (p: PlayerId) => `cards:${p}`,
  /** Played events (public). */
  DISCARD: 'discard' as const,
};
