import type { GameOver, GameState } from '@obg/engine';

export type EndCondition<G> = (s: GameState<G>) => GameOver | undefined;

/** Combines end conditions; yields the first defined result. */
export function anyOf<G>(...c: EndCondition<G>[]): EndCondition<G> {
  return (s) => {
    for (const cond of c) {
      const r = cond(s);
      if (r !== undefined) return r;
    }
    return undefined;
  };
}
