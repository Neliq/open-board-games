import { defineGame, redactForViewer, turnOrder, type GameDefinition, type GameState } from '@obg/engine';
import { z } from 'zod';
import { COLORS, ids } from './constants';
import {
  applyAbandonTunnel,
  applyClaim,
  applyDrawCard,
  applyDrawTickets,
  applyKeep,
  applyPayTunnel,
  applyStation,
  enumerateClaim,
  enumerateDrawCard,
  enumerateKeep,
  enumeratePayTunnel,
  enumerateStation,
  finishTurn,
  isClaimLegal,
  isDrawCardLegal,
  isDrawTicketsLegal,
  isKeepLegal,
  isPayTunnelLegal,
  isStationLegal,
  mustPass,
  type IronMeridianMoves,
} from './moves';
import { setupIronMeridian } from './setup';
import type { IronMeridianG } from './state';

const payment = { color: z.enum(COLORS).nullable(), wilds: z.number().int().min(0).max(8) };
const empty = z.object({}).strict() as z.ZodType<Record<string, never>>;
const secret = new Set<string>([ids.DECK, ids.TICKETS, ids.BOX]);

/** Once the game is over every hand and ticket is shown; the piles keep their order secret. */
function revealed(s: GameState<IronMeridianG>): GameState<IronMeridianG> {
  const zones = Object.fromEntries(
    Object.entries(s.table.zones).map(([id, z]) => [
      id,
      z.visibility === 'public' || secret.has(id) ? z : { ...z, visibility: 'public' as const },
    ]),
  );
  return { ...s, table: { ...s.table, zones } };
}

export const ironMeridian: GameDefinition<IronMeridianG, IronMeridianMoves> = defineGame({
  id: 'iron-meridian',
  players: { min: 2, max: 5 },
  setup: setupIronMeridian,
  // Seat order, first seat starts: everyone first picks tickets, then the first seat plays.
  turnOrder: { ...turnOrder.clockwise(), first: (players) => players[0]! },
  phases: {
    pick: { moves: ['keepTickets'] },
    main: { moves: ['drawCard', 'claimRoute', 'drawTickets', 'buildStation', 'pass'] },
    draw: { moves: ['drawCard'] },
    tunnel: { moves: ['payTunnel', 'abandonTunnel'] },
    tickets: { moves: ['keepTickets'] },
  },
  startPhase: 'pick',
  playerView: (s, viewer) => redactForViewer(s.ctx.gameover ? revealed(s) : s, viewer),
  moves: {
    drawCard: {
      payload: z.object({ from: z.union([z.literal('deck'), z.number().int().min(0).max(4)]) }),
      isLegal: isDrawCardLegal,
      enumerate: enumerateDrawCard,
      apply: applyDrawCard,
    },
    claimRoute: {
      payload: z.object({ route: z.string(), ...payment }),
      isLegal: isClaimLegal,
      enumerate: enumerateClaim,
      apply: applyClaim,
    },
    payTunnel: {
      payload: z.object({ wilds: z.number().int().min(0).max(3) }),
      isLegal: isPayTunnelLegal,
      enumerate: enumeratePayTunnel,
      apply: applyPayTunnel,
    },
    abandonTunnel: { payload: empty, enumerate: () => [{}], apply: applyAbandonTunnel },
    drawTickets: {
      payload: empty,
      isLegal: isDrawTicketsLegal,
      enumerate: (s) => (isDrawTicketsLegal(s) === true ? [{}] : []),
      apply: applyDrawTickets,
    },
    keepTickets: {
      payload: z.object({ keep: z.array(z.string()).min(1).max(4) }),
      isLegal: isKeepLegal,
      enumerate: enumerateKeep,
      apply: applyKeep,
    },
    buildStation: {
      payload: z.object({ city: z.string(), ...payment }),
      isLegal: isStationLegal,
      enumerate: enumerateStation,
      apply: applyStation,
    },
    pass: {
      payload: empty,
      isLegal: (s, p) => (mustPass(s, p) ? true : 'you can still draw, claim or build'),
      enumerate: (s, p) => (mustPass(s, p) ? [{}] : []),
      apply: finishTurn,
    },
  },
});
