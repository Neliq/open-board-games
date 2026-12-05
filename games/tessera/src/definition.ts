import { defineGame, turnOrder, type GameDefinition } from '@obg/engine';
import { z } from 'zod';
import { applyPlace, enumeratePlace, isPlaceLegal, type TesseraMoves } from './moves';
import { setupTessera } from './setup';
import { SHAPE_IDS, type ShapeId } from './shapes';
import type { TesseraG } from './state';

export const tessera: GameDefinition<TesseraG, TesseraMoves> = defineGame({
  id: 'tessera',
  players: { min: 2, max: 4 },
  setup: setupTessera,
  // The first seat starts. Later turns are handed on by the move itself (it skips seats that are out).
  turnOrder: { ...turnOrder.clockwise(), first: (players) => players[0]! },
  // Everything on the board and in the trays is open information: the default view shows it all.
  moves: {
    place: {
      payload: z.object({
        piece: z.enum(SHAPE_IDS as [ShapeId, ...ShapeId[]]),
        orient: z.number().int().min(0).max(7),
        x: z.number().int(),
        y: z.number().int(),
      }),
      isLegal: isPlaceLegal,
      enumerate: enumeratePlace,
      apply: applyPlace,
    },
  },
});
