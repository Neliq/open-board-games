import { defineGame, redactForViewer, turnOrder, type GameDefinition, type GameState } from '@obg/engine';
import { z } from 'zod';
import { GEMS, LEVELS, TOKENS, ids } from './constants';
import {
  applyBuy,
  applyReserve,
  applyTakeGems,
  enumerateBuy,
  enumerateReserve,
  enumerateTakeGems,
  isBuyLegal,
  isReserveLegal,
  isTakeGemsLegal,
  mustPass,
  type GemGuildMoves,
} from './moves';
import { setupGemGuild } from './setup';
import type { GemGuildG } from './state';
import { finishTurn } from './turn';

const gem = z.enum(GEMS);
const turnEnd = { discard: z.array(z.enum(TOKENS)).optional(), noble: z.string().optional() };
const decks = new Set<string>(LEVELS.map(ids.deck));

/** Once the game is over every zone is shown except the decks, whose order stays secret. */
function revealed(s: GameState<GemGuildG>): GameState<GemGuildG> {
  const zones = Object.fromEntries(
    Object.entries(s.table.zones).map(([id, z]) => [
      id,
      z.visibility === 'public' || decks.has(id) ? z : { ...z, visibility: 'public' as const },
    ]),
  );
  return { ...s, table: { ...s.table, zones } };
}

export const gemGuild: GameDefinition<GemGuildG, GemGuildMoves> = defineGame({
  id: 'gem-guild',
  players: { min: 2, max: 4 },
  setup: setupGemGuild,
  // Seat order, first seat starts: the last round is counted from the first seat.
  turnOrder: { ...turnOrder.clockwise(), first: (players) => players[0]! },
  playerView: (s, viewer) => redactForViewer(s.ctx.gameover ? revealed(s) : s, viewer),
  moves: {
    takeGems: {
      payload: z.object({ gems: z.array(gem).min(1).max(3), ...turnEnd }),
      isLegal: isTakeGemsLegal,
      enumerate: enumerateTakeGems,
      apply: applyTakeGems,
    },
    reserve: {
      payload: z.object({ card: z.string(), ...turnEnd }),
      isLegal: isReserveLegal,
      enumerate: enumerateReserve,
      apply: applyReserve,
    },
    buy: {
      payload: z.object({ card: z.string(), noble: z.string().optional() }),
      isLegal: isBuyLegal,
      enumerate: enumerateBuy,
      apply: applyBuy,
    },
    pass: {
      payload: z.object({}),
      isLegal: (s, p) => (mustPass(s, p) ? true : 'you can still take, reserve or buy'),
      enumerate: (s, p) => (mustPass(s, p) ? [{}] : []),
      apply: finishTurn,
    },
  },
});
