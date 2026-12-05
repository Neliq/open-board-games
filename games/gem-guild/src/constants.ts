import type { PlayerId } from '@obg/engine';

/** The five gem colours, in the canonical display order. */
export const GEMS = ['white', 'blue', 'green', 'red', 'black'] as const;
export type Gem = (typeof GEMS)[number];
/** Gold is the wild token: it pays for any gem and is only won by reserving a card. */
export const GOLD = 'gold';
export type Token = Gem | typeof GOLD;
export const TOKENS: readonly Token[] = [...GEMS, GOLD];

export const LEVELS = [1, 2, 3] as const;
export type Level = (typeof LEVELS)[number];

/** Face-up cards per level. */
export const MARKET_SIZE = 4;
/** Tokens a player may hold at the end of their turn (gold included). */
export const TOKEN_LIMIT = 10;
/** Cards a player may hold reserved. */
export const RESERVE_LIMIT = 3;
/** Taking two of one gem needs at least this many in its pile before taking. */
export const TAKE_TWO_MIN = 4;
/** Prestige that triggers the last round. */
export const WIN_POINTS = 15;
export const NOBLE_POINTS = 3;
/** Gem tokens per colour by player count; gold is always 5. */
export const GEM_SUPPLY: Record<number, number> = { 2: 4, 3: 5, 4: 7 };
export const GOLD_SUPPLY = 5;

export const ids = {
  /** Face-down draw pile of a level (hidden). */
  deck: (l: Level) => `deck:${l}`,
  /** One face-up market slot (holds 0 or 1 card); slots keep their position when a deck runs dry. */
  slot: (l: Level, i: number) => `market:${l}:${i}`,
  /** Face-up nobles still waiting for a visit. */
  NOBLES: 'nobles',
  /** Nobles left out of this game (hidden). */
  NOBLES_UNUSED: 'nobles:unused',
  /** A player's reserved cards (only the owner sees them). */
  reserve: (p: PlayerId) => `reserve:${p}`,
  /** A player's bought cards (public). */
  tableau: (p: PlayerId) => `tableau:${p}`,
  /** Nobles that visited a player (public). */
  noblesOf: (p: PlayerId) => `nobles:${p}`,
};
