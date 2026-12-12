import type { PlayerId } from '@obg/engine';

/** The eight car colours, in display order. Routes of a colour take cards of that colour. */
export const COLORS = ['purple', 'blue', 'orange', 'yellow', 'white', 'green', 'black', 'red'] as const;
export type Color = (typeof COLORS)[number];
/** The wild card (an engine): stands in for any colour, and ferries need them. */
export const WILD = 'wild';
export type CardColor = Color | typeof WILD;
/** A gray route takes cards of any one colour. */
export type RouteColor = Color | 'gray';

export const CARDS_PER_COLOR = 12;
export const WILD_CARDS = 14;
export const STARTING_HAND = 4;
export const MARKET_SIZE = 5;
/** Face-up engines that sweep the whole market away. */
export const MARKET_WILD_LIMIT = 3;
export const TRAINS = 45;
export const STATIONS = 3;
/** Points for every station never built. */
export const STATION_POINTS = 4;
/** Trains left (or fewer) that start the last round. */
export const LAST_ROUND_TRAINS = 2;
/** Cards a tunnel turns over. */
export const TUNNEL_REVEAL = 3;
export const TICKET_DRAW = 3;
/** Regular tickets dealt at the start (plus one long one). */
export const START_TICKETS = 3;
export const LONGEST_BONUS = 10;
/** With this many players or fewer, only one track of a double route may be used. */
export const SINGLE_TRACK_MAX_PLAYERS = 3;

/** Points for claiming a route, by its length. */
export const ROUTE_POINTS: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15, 7: 18, 8: 21 };

export const ids = {
  /** Face-down train cards (hidden). */
  DECK: 'deck',
  /** Played train cards, face up. */
  DISCARD: 'discard',
  /** One face-up market slot (0 or 1 card). */
  slot: (i: number) => `market:${i}`,
  /** Cards a tunnel turned over (public, discarded at the end of the turn). */
  REVEAL: 'reveal',
  /** Cards played onto a tunnel while its extra cost is pending (public). */
  TUNNEL: 'tunnel',
  hand: (p: PlayerId) => `hand:${p}`,
  /** Face-down tickets. */
  TICKETS: 'tickets',
  /** Tickets out of the game: unused long ones and the ones thrown back at the start (hidden). */
  BOX: 'box',
  /** Tickets a player is choosing from (owner only). */
  offer: (p: PlayerId) => `offer:${p}`,
  /** Tickets a player keeps (owner only, until the game ends). */
  tickets: (p: PlayerId) => `tickets:${p}`,
};
