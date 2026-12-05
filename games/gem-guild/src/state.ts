import type { PlayerId } from '@obg/engine';
import type { Gem, Level, Token } from './constants';

export type TokenCounts = Record<Token, number>;
export type GemCost = Partial<Record<Gem, number>>;

/** Props of a development card entity (`type: 'card'`, id `card:<level>:<n>`). */
export interface CardProps {
  level: Level;
  /** The permanent discount the card gives once bought. */
  bonus: Gem;
  points: number;
  cost: GemCost;
}

/** Props of a noble tile entity (`type: 'noble'`, id `noble:<n>`). */
export interface NobleProps {
  points: number;
  /** Bonuses (bought cards per colour) needed for the visit. */
  need: GemCost;
}

/** Game-specific state. Tokens are counters, not entities; cards and nobles are entities in zones. */
export interface GemGuildG {
  supply: TokenCounts;
  tokens: Record<PlayerId, TokenCounts>;
  /** Set once someone reaches 15 prestige: the round is played out, then the game ends. */
  lastRound: boolean;
}
