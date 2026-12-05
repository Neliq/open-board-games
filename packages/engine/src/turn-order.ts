import type { TurnOrder } from './game.js';
import { EngineError } from './table.js';

export const turnOrder: { clockwise(): TurnOrder } = {
  clockwise: () => ({
    first: (players, rng) => rng.pick(players),
    next: (ctx) => {
      const i = ctx.players.indexOf(ctx.currentPlayer);
      if (i < 0) throw new EngineError(`Unknown current player: ${ctx.currentPlayer}`);
      return ctx.players[(i + 1) % ctx.players.length]!;
    },
  }),
};
