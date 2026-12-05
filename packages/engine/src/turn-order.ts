import type { TurnOrder } from './game';
import { EngineError } from './table';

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
