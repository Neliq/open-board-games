import { moveEntities } from '@obg/engine';
import type { GameEvent, GameState, Rng } from '@obg/engine';
import { rollDice } from '@obg/components/dice';
import { moveGroup } from '@obg/components/stack';
import { backTarget, type NodeId } from '@obg/components/boards/graph';
import { boardOf, isCracked } from './board';
import { FROG_COLORS, REROLL_WHEN_POOL_SIZE, SINK_ON_LANDING, ids, type FrogColor } from './constants';
import type { LilyLeapG } from './state';

export function resolveLanding(
  draft: GameState<LilyLeapG>,
  node: NodeId,
  emit: (e: GameEvent) => void,
): void {
  const g = draft.g;
  const board = boardOf(draft);
  const count = (g.landings[node] ?? 0) + 1;
  g.landings[node] = count;
  if (!isCracked(board, node) || count < SINK_ON_LANDING || g.sunk.includes(node)) return;

  g.sunk.push(node);
  const sunk = new Set(g.sunk);
  const to = backTarget(board, node, (n) => sunk.has(n));
  const frogs = [...(draft.table.zones[ids.pad(node)]?.entities ?? [])];
  moveGroup(draft.table, frogs, ids.pad(to));
  emit({ type: 'PadSank', node });
  emit({ type: 'StackWashedBack', from: node, to, frogs });
}

export function maybeReroll(
  draft: GameState<LilyLeapG>,
  rng: Rng,
  emit: (e: GameEvent) => void,
): void {
  const t = draft.table;
  if ((t.zones[ids.POOL]?.entities.length ?? 0) !== REROLL_WHEN_POOL_SIZE) return;
  const used = [...(t.zones[ids.USED]?.entities ?? [])];
  if (used.length > 0) moveEntities(t, used, ids.POOL);
  const rolled = rollDice(t, FROG_COLORS.map(ids.die), rng);
  const values = {} as Record<FrogColor, number>;
  for (const c of FROG_COLORS) values[c] = rolled[ids.die(c)]!;
  emit({ type: 'DiceRolled', values });
}
