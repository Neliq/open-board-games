import { EngineError } from '@obg/engine';
import { type Bag, add, covers, isBag, subtract, total } from '../resources/logic';

export interface Offer<K extends string> {
  from: string;
  give: Bag<K>;
  want: Bag<K>;
}

function countsProblem(side: string, b: Record<string, number>): string | null {
  if (!isBag(b)) return `${side} counts must be non-negative whole numbers`;
  if (Object.values(b).some((n) => n === 0)) return `${side} counts must be at least 1`;
  if (total(b) === 0) return `${side} nothing`;
  return null;
}

/** null = valid. */
export function offerProblem<K extends string>(o: Offer<K>, fromHand: Bag<K>): string | null {
  const giveProblem = countsProblem('give', o.give as Record<string, number>);
  if (giveProblem) return giveProblem;
  const wantProblem = countsProblem('want', o.want as Record<string, number>);
  if (wantProblem) return wantProblem;
  if (Object.keys(o.give).some((k) => k in o.want)) return 'a resource cannot be on both sides';
  if (!covers(fromHand, o.give)) return 'you do not have what you offer';
  return null;
}

/** `a` gives `aGives` to `b`, `b` gives `bGives` to `a`. Throws before changing anything. */
export function swap<K extends string>(
  a: Bag<K>,
  b: Bag<K>,
  aGives: Bag<K>,
  bGives: Bag<K>,
): void {
  if (!covers(a, aGives) || !covers(b, bGives)) throw new EngineError('a side cannot pay its part');
  subtract(a, aGives);
  subtract(b, bGives);
  add(a, bGives);
  add(b, aGives);
}
