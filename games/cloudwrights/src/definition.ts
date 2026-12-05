import { defineGame, redactForViewer, type GameDefinition } from '@obg/engine';
import { z } from 'zod';
import {
  applyNudge,
  applyProduce,
  applyRoll,
  applyStorm,
  enumerateNudge,
  enumerateStorm,
  isNudgeLegal,
  isStormLegal,
  type NudgePayload,
  type StormPayload,
} from './moves/roll';
import {
  applyBuyCard,
  applyLevyGive,
  applyPlayEvent,
  enumerateBuyCard,
  enumerateLevyGive,
  enumeratePlayEvent,
  isBuyCardLegal,
  isLevyGiveLegal,
  isPlayEventLegal,
  type BuyCardPayload,
  type LevyGivePayload,
  type PlayEventPayload,
} from './moves/cards';
import { applyBuild, enumerateBuild, isBuildLegal, type BuildPayload } from './moves/build';
import { applyEndTurn, enumerateEndTurn, isEndTurnLegal, type EndTurnPayload } from './moves/turn';
import {
  applyAnswer,
  applyBankTrade,
  applyOffer,
  applyPickPartner,
  enumerateAnswer,
  enumerateBankTrade,
  enumerateOffer,
  enumeratePickPartner,
  isAnswerLegal,
  isBankTradeLegal,
  isOfferLegal,
  isPickPartnerLegal,
  type AnswerPayload,
  type BankTradePayload,
  type OfferPayload,
  type PickPartnerPayload,
} from './moves/trade';
import { BASE, RESOURCES } from './constants';
import { applyPlace, enumeratePlace, isPlaceLegal, snakeOrder, type PlacePayload } from './moves/setup';
import { setupCloudwrights } from './setup';
import { pointsOf } from './queries';
import { WIN_POINTS } from './constants';
import type { CloudwrightsG } from './state';

export type CloudwrightsMoves = {
  place: PlacePayload;
  roll: Record<string, never>;
  nudge: NudgePayload;
  produce: Record<string, never>;
  moveStorm: StormPayload;
  build: BuildPayload;
  endTurn: EndTurnPayload;
  bankTrade: BankTradePayload;
  offer: OfferPayload;
  answer: AnswerPayload;
  pickPartner: PickPartnerPayload;
  buyCard: BuyCardPayload;
  playEvent: PlayEventPayload;
  levyGive: LevyGivePayload;
};

export const cloudwrights: GameDefinition<CloudwrightsG, CloudwrightsMoves> = defineGame({
  id: 'cloudwrights',
  players: { min: 2, max: 4 },
  setup: setupCloudwrights,
  turnOrder: snakeOrder,
  // Frontier tiles and the deck sit in hidden zones; everything else is public.
  playerView: (s, viewer) => redactForViewer(s, viewer),
  phases: {
    setup: { moves: ['place'] },
    roll: { moves: ['roll'] },
    nudge: { moves: ['nudge', 'produce'] },
    storm: { moves: ['moveStorm'] },
    act: { moves: ['build', 'endTurn', 'bankTrade', 'offer', 'answer', 'pickPartner', 'buyCard', 'playEvent', 'levyGive'] },
  },
  endIf: (s) =>
    s.ctx.phase !== 'setup' && pointsOf(s, s.ctx.currentPlayer) >= WIN_POINTS
      ? { winners: [s.ctx.currentPlayer], reason: 'points' }
      : undefined,
  moves: {
    place: {
      payload: z.object({ corner: z.string(), edge: z.string() }),
      isLegal: isPlaceLegal,
      enumerate: enumeratePlace,
      apply: applyPlace,
    },
    roll: { payload: z.object({}), enumerate: () => [{}], apply: applyRoll },
    nudge: {
      payload: z.object({ die: z.union([z.literal(0), z.literal(1)]), delta: z.union([z.literal(-1), z.literal(1)]) }),
      isLegal: isNudgeLegal,
      enumerate: enumerateNudge,
      apply: applyNudge,
    },
    produce: { payload: z.object({}), enumerate: () => [{}], apply: applyProduce },
    moveStorm: {
      payload: z.object({ hex: z.string().nullable() }),
      isLegal: isStormLegal,
      enumerate: enumerateStorm,
      apply: applyStorm,
    },
    build: {
      payload: z.object({ kind: z.enum(['bridge', 'camp', 'village']), at: z.string() }),
      isLegal: isBuildLegal,
      enumerate: enumerateBuild,
      apply: applyBuild,
    },
    bankTrade: {
      payload: z.object({ give: z.enum(BASE), get: z.enum(RESOURCES) }),
      isLegal: isBankTradeLegal,
      enumerate: enumerateBankTrade,
      apply: applyBankTrade,
    },
    offer: {
      payload: z.object({
        give: z.partialRecord(z.enum(RESOURCES), z.number()),
        want: z.partialRecord(z.enum(RESOURCES), z.number()),
        to: z.string(),
      }),
      isLegal: isOfferLegal,
      enumerate: enumerateOffer,
      apply: applyOffer,
    },
    answer: {
      payload: z.object({ accept: z.boolean() }),
      isLegal: isAnswerLegal,
      enumerate: enumerateAnswer,
      apply: applyAnswer,
    },
    pickPartner: {
      payload: z.object({ partner: z.string().nullable() }),
      isLegal: isPickPartnerLegal,
      enumerate: enumeratePickPartner,
      apply: applyPickPartner,
    },
    buyCard: {
      payload: z.object({ card: z.string() }),
      isLegal: isBuyCardLegal,
      enumerate: enumerateBuyCard,
      apply: applyBuyCard,
    },
    playEvent: {
      payload: z.object({
        card: z.string(),
        hex: z.string().nullable().optional(),
        take: z.partialRecord(z.enum(BASE), z.number()).optional(),
      }),
      isLegal: isPlayEventLegal,
      enumerate: enumeratePlayEvent,
      apply: applyPlayEvent,
    },
    levyGive: {
      payload: z.object({ resource: z.enum(RESOURCES) }),
      isLegal: isLevyGiveLegal,
      enumerate: enumerateLevyGive,
      apply: applyLevyGive,
    },
    endTurn: {
      payload: z.object({ discard: z.partialRecord(z.enum(RESOURCES), z.number()).optional() }),
      isLegal: isEndTurnLegal,
      enumerate: enumerateEndTurn,
      apply: applyEndTurn,
    },
  },
});
