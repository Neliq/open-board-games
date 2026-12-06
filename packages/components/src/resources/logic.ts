import { EngineError } from '@obg/engine';

export type Bag<K extends string> = Partial<Record<K, number>>;

function entries<K extends string>(b: Bag<K>): [K, number][] {
  return Object.entries(b) as [K, number][];
}

export function total<K extends string>(b: Bag<K>): number {
  let sum = 0;
  for (const [, n] of entries(b)) sum += n;
  return sum;
}

/** Mutates `into` (safe on Immer drafts). */
export function add<K extends string>(into: Bag<K>, b: Bag<K>): void {
  for (const [k, n] of entries(b)) into[k] = (into[k] ?? 0) + n;
}

/** Mutates `from`; throws before changing anything if any count would go below 0. */
export function subtract<K extends string>(from: Bag<K>, b: Bag<K>): void {
  if (!covers(from, b)) throw new EngineError('cannot subtract more than the bag holds');
  for (const [k, n] of entries(b)) {
    const left = (from[k] ?? 0) - n;
    if (left === 0) delete from[k];
    else from[k] = left;
  }
}

/** Exact cover, no wild. */
export function covers<K extends string>(have: Bag<K>, need: Bag<K>): boolean {
  return entries(need).every(([k, n]) => (have[k] ?? 0) >= n);
}

export function isBag(b: Record<string, number>): boolean {
  return Object.values(b).every((n) => Number.isInteger(n) && n >= 0);
}

/**
 * The exact payment for `cost`: each cost key from `have` first, the shortfall
 * from `wild`. A wild key inside the cost is paid from the wild key only. Null
 * if unaffordable.
 */
export function payWithWild<K extends string>(
  have: Bag<K>,
  cost: Bag<K>,
  wild: K,
): Bag<K> | null {
  const pay: Bag<K> = {};
  let wildUsed = cost[wild] ?? 0;
  for (const [k, n] of entries(cost)) {
    if (k === wild || n <= 0) continue;
    const own = Math.min(have[k] ?? 0, n);
    if (own > 0) pay[k] = own;
    wildUsed += n - own;
  }
  if (wildUsed > (have[wild] ?? 0)) return null;
  if (wildUsed > 0) pay[wild] = wildUsed;
  return pay;
}
