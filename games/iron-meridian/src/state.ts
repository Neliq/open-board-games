import type { PlayerId } from '@obg/engine';
import type { CardColor, Color } from './constants';

/** Props of a train card entity (`type: 'card'`, id `card:<n>`). */
export interface CardProps {
  color: CardColor;
}

/** Props of a ticket entity (`type: 'ticket'`, id `ticket:<n>` or `long:<n>`). */
export interface TicketProps {
  a: string;
  b: string;
  points: number;
  long: boolean;
}

/** A tunnel claim waiting on its extra cards. The played cards wait in the `tunnel` zone. */
export interface PendingTunnel {
  route: string;
  /** The colour played; null when only engines were played. */
  color: Color | null;
  /** Extra cards owed: one per turned-over card matching the colour played (engines always match). */
  extra: number;
}

/** One player's final tally. */
export interface FinalScore {
  routes: number;
  /** Kept tickets with whether they were completed. */
  tickets: { id: string; points: number; done: boolean }[];
  ticketPoints: number;
  /** Points for stations never built. */
  stationPoints: number;
  /** Length of the player's longest continuous line. */
  longest: number;
  longestBonus: number;
  total: number;
  /** For each built station, the rival route it borrowed (null when none helped). */
  borrowed: Record<string, string | null>;
}

/** Game-specific state. Cards and tickets are entities in zones; the board is plain data. */
export interface IronMeridianG {
  /** Claimed routes: route id → owner. */
  routes: Record<string, PlayerId>;
  /** Built stations: city id → owner. */
  stations: Record<string, PlayerId>;
  /** Trains each player has left. */
  trains: Record<PlayerId, number>;
  /** Points scored for routes so far. */
  score: Record<PlayerId, number>;
  tunnel: PendingTunnel | null;
  /** Turns left once someone is down to 2 trains; null before then. */
  finalTurns: number | null;
  /** Set when the game ends. */
  final: Record<PlayerId, FinalScore> | null;
}
