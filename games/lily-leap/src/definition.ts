import { defineGame, type GameDefinition } from '@obg/engine';
import { z } from 'zod';
import { FROG_COLORS } from './constants';
import { applyTakeDie, enumerateTakeDie, isTakeDieLegal, type TakeDiePayload } from './movement';
import { BOARD } from './board';
import { setupLilyLeap } from './setup';
import { maybeReroll, resolveLanding } from './sinking';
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
        const moved = api.payload.path.length > 0;
        const dest = applyTakeDie(draft, api);
        // Task 11: lotus/win check goes here (on win: endGame and return, skipping reroll/endTurn).
        if (moved && dest !== BOARD.start && dest !== BOARD.goal) {
          resolveLanding(draft, dest, api.emit);
        }
        maybeReroll(draft, api.rng, api.emit);
        api.endTurn();
      },
    },
  },
});
