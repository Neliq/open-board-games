import { defineGame, redactForViewer, type GameDefinition } from '@obg/engine';
import { z } from 'zod';
import { applyPlace, enumeratePlace, isPlaceLegal, snakeOrder, type PlacePayload } from './moves/setup';
import { setupCloudwrights } from './setup';
import type { CloudwrightsG } from './state';

export type CloudwrightsMoves = {
  place: PlacePayload;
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
    roll: { moves: [] },
    nudge: { moves: [] },
    storm: { moves: [] },
    act: { moves: [] },
  },
  moves: {
    place: {
      payload: z.object({ corner: z.string(), edge: z.string() }),
      isLegal: isPlaceLegal,
      enumerate: enumeratePlace,
      apply: applyPlace,
    },
  },
});
