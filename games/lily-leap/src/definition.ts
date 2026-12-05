import { defineGame, type GameDefinition } from '@obg/engine';
import { z } from 'zod';
import { FROG_COLORS } from './constants';
import { applyTakeDie, enumerateTakeDie, isTakeDieLegal, type TakeDiePayload } from './movement';
import { setupLilyLeap } from './setup';
import type { LilyLeapG } from './state';

export const lilyLeap: GameDefinition<LilyLeapG, { takeDie: TakeDiePayload }> = defineGame({
  id: 'lily-leap',
  players: { min: 2, max: 5 },
  setup: setupLilyLeap,
  moves: {
    takeDie: {
      payload: z.object({ color: z.enum(FROG_COLORS), path: z.array(z.string()) }),
      isLegal: (s, _player, p) => isTakeDieLegal(s, p),
      enumerate: (s) => enumerateTakeDie(s),
      apply: (draft, api) => {
        applyTakeDie(draft, api);
        api.endTurn();
      },
    },
  },
});
