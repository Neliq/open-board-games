import { GEMS, LEVELS, NOBLE_POINTS, type Level } from './constants';
import type { CardProps, GemCost, NobleProps } from './state';

/** Gem counts relative to a colour: index 0 is that colour, then the colours after it in GEMS (wrapping). */
type Relative = readonly [number, number, number, number, number];

/**
 * Gem Guild's own card list. Each template becomes one card per bonus colour with its cost rotated
 * along, so every colour gets the same cards (8 / 6 / 4 per level) and is asked for equally often.
 */
const CARD_TEMPLATES: Record<Level, readonly { points: number; cost: Relative }[]> = {
  1: [
    { points: 0, cost: [0, 1, 1, 1, 0] },
    { points: 0, cost: [0, 0, 1, 0, 2] },
    { points: 0, cost: [0, 2, 0, 2, 0] },
    { points: 0, cost: [0, 1, 0, 1, 2] },
    { points: 0, cost: [1, 1, 0, 2, 0] },
    { points: 0, cost: [0, 2, 1, 0, 2] },
    { points: 0, cost: [0, 1, 0, 3, 1] },
    { points: 1, cost: [0, 0, 0, 4, 0] },
  ],
  2: [
    { points: 1, cost: [0, 3, 2, 0, 2] },
    { points: 1, cost: [2, 0, 2, 3, 0] },
    { points: 2, cost: [0, 4, 0, 1, 3] },
    { points: 2, cost: [0, 0, 3, 0, 3] },
    { points: 2, cost: [0, 0, 0, 0, 5] },
    { points: 3, cost: [0, 0, 6, 0, 0] },
  ],
  3: [
    { points: 3, cost: [2, 3, 0, 4, 3] },
    { points: 4, cost: [0, 0, 7, 0, 0] },
    { points: 4, cost: [0, 6, 3, 0, 3] },
    { points: 5, cost: [3, 7, 0, 0, 0] },
  ],
};

/** Nobles: 4 + 4 of two colours, or 3 + 3 + 3 of three, each rotated through the five colours. */
const NOBLE_TEMPLATES: readonly Relative[] = [
  [4, 0, 4, 0, 0],
  [3, 3, 0, 3, 0],
];

function rotate(rel: Relative, shift: number): GemCost {
  const out: GemCost = {};
  rel.forEach((n, k) => {
    if (n > 0) out[GEMS[(shift + k) % GEMS.length]!] = n;
  });
  return out;
}

export const cardId = (level: Level, n: number) => `card:${level}:${n}`;
export const nobleId = (n: number) => `noble:${n}`;

/** Every development card by id (`card:<level>:<n>`, n counted per level from 0). */
export const CARDS: Readonly<Record<string, CardProps>> = Object.fromEntries(
  LEVELS.flatMap((level) =>
    CARD_TEMPLATES[level].flatMap((tpl, t) =>
      GEMS.map((bonus, i) => [
        cardId(level, t * GEMS.length + i),
        { level, bonus, points: tpl.points, cost: rotate(tpl.cost, i) } satisfies CardProps,
      ]),
    ),
  ),
);

/** All ten noble tiles by id (`noble:<n>`). */
export const NOBLES: Readonly<Record<string, NobleProps>> = Object.fromEntries(
  NOBLE_TEMPLATES.flatMap((need, t) =>
    GEMS.map((_, i) => [
      nobleId(t * GEMS.length + i),
      { points: NOBLE_POINTS, need: rotate(need, i) } satisfies NobleProps,
    ]),
  ),
);
