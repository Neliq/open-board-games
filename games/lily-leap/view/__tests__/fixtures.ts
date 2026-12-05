import { applyMove, createScenarioMatch, moveEntities, type GameEvent, type GameState } from '@obg/engine';
import type { DieProps } from '@obg/components/dice';
import type { NodeId } from '@obg/components/boards/graph';
import { DIE_FACES, ids, lilyLeap, type FrogColor, type LilyLeapG } from '../../src';

export interface Placement {
  /** pad node -> colors bottom to top */
  pads?: Record<NodeId, FrogColor[]>;
  /** die color -> forced value */
  dice?: Partial<Record<FrogColor, number>>;
  /** dice to move from pool to used */
  used?: FrogColor[];
  landings?: Record<NodeId, number>;
  sunk?: NodeId[];
  forcedRolls?: number[];
}

export function scenario(p: Placement = {}): GameState<LilyLeapG> {
  return createScenarioMatch<LilyLeapG>(lilyLeap, {
    id: 'view',
    players: ['p1', 'p2', 'p3'],
    seed: 7,
    ...(p.forcedRolls ? { forcedRolls: p.forcedRolls } : {}),
    setup: (draft) => {
      for (const [node, colors] of Object.entries(p.pads ?? {})) {
        moveEntities(draft.table, colors.map(ids.frog), ids.pad(node));
      }
      for (const [color, value] of Object.entries(p.dice ?? {})) {
        const die = draft.table.entities[ids.die(color as FrogColor)];
        (die!.props as DieProps).faceIndex = (DIE_FACES as readonly number[]).indexOf(value);
      }
      if (p.used) moveEntities(draft.table, p.used.map(ids.die), ids.USED);
      if (p.landings) draft.g.landings = { ...p.landings };
      if (p.sunk) draft.g.sunk = [...p.sunk];
    },
  });
}

/** Applies takeDie for the current player and returns the events. */
export function take(s: GameState<LilyLeapG>, color: FrogColor, path: NodeId[]): GameEvent[] {
  const r = applyMove(lilyLeap, s, s.ctx.currentPlayer, { move: 'takeDie', payload: { color, path } });
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r.events;
}
