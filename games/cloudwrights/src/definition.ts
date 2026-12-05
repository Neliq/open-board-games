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
import { applyBuild, enumerateBuild, isBuildLegal, type BuildPayload } from './moves/build';
import { applyEndTurn, enumerateEndTurn, isEndTurnLegal, type EndTurnPayload } from './moves/turn';
import { RESOURCES } from './constants';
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
    act: { moves: ['build', 'endTurn'] },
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
    endTurn: {
      payload: z.object({ discard: z.partialRecord(z.enum(RESOURCES), z.number()).optional() }),
      isLegal: isEndTurnLegal,
      enumerate: enumerateEndTurn,
      apply: applyEndTurn,
    },
  },
});
