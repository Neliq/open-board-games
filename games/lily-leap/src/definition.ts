import { defineGame, redactForViewer, type GameDefinition } from '@obg/engine';
import { z } from 'zod';
import { FROG_COLORS } from './constants';
import { applyTakeDie, enumerateTakeDie, isTakeDieLegal, type TakeDiePayload } from './movement';
import { GOAL, LILY_LEAP_MAPS, START } from './board';
import { setupLilyLeap } from './setup';
import { maybeReroll, resolveLanding } from './sinking';
import type { LilyLeapG } from './state';
import { decideWinners, rolesOf } from './winning';

export const lilyLeap: GameDefinition<LilyLeapG, { takeDie: TakeDiePayload }> = defineGame({
  id: 'lily-leap',
  players: { min: 2, max: 5 },
  maps: LILY_LEAP_MAPS,
  setup: setupLilyLeap,
  // Once the game is over all colors are revealed (spec §4); the rng is still never exposed.
  playerView: (s, viewer) =>
    s.ctx.gameover
      ? { ...s, ctx: { ...s.ctx, rng: { kind: 'redacted' } } }
      : redactForViewer(s, viewer),
  moves: {
    takeDie: {
      payload: z.object({ color: z.enum(FROG_COLORS), path: z.array(z.string()) }),
      isLegal: (s, _player, p) => isTakeDieLegal(s, p),
      enumerate: (s) => enumerateTakeDie(s),
      apply: (draft, api) => {
        const moved = api.payload.path.length > 0;
        const dest = applyTakeDie(draft, api);
        if (dest === GOAL) {
          const over = decideWinners(draft, api.payload.color);
          api.emit({ type: 'GameWon', winners: over.winners, mover: api.payload.color });
          api.emit({ type: 'RolesRevealed', roles: rolesOf(draft.table) });
          api.endGame(over);
          return;
        }
        if (moved && dest !== START && dest !== GOAL) {
          resolveLanding(draft, dest, api.emit);
        }
        maybeReroll(draft, api.rng, api.emit);
        api.endTurn();
      },
    },
  },
});
