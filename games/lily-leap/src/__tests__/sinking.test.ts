import { describe, expect, it } from 'vitest';
import {
  applyMove,
  createScenarioMatch,
  entitiesIn,
  moveEntities,
  type GameState,
} from '@obg/engine';
import type { DieProps } from '@obg/components/dice';
import type { NodeId } from '@obg/components/boards/graph';
import { DIE_FACES, ids, type FrogColor } from '../constants';
import type { LilyLeapG } from '../state';
import { lilyLeap } from '../definition';
import { legalPaths } from '../movement';

interface Placement {
  pads?: Record<NodeId, FrogColor[]>;
  dice?: Partial<Record<FrogColor, number>>;
  used?: FrogColor[];
  landings?: Record<NodeId, number>;
  sunk?: NodeId[];
  forcedRolls?: number[];
}

function scenario(p: Placement): GameState<LilyLeapG> {
  return createScenarioMatch<LilyLeapG>(lilyLeap, {
    id: 'sinking',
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

function take(s: GameState<LilyLeapG>, color: string, path: string[]) {
  const r = applyMove(lilyLeap, s, s.ctx.currentPlayer, {
    move: 'takeDie',
    payload: { color, path },
  });
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
}

function stack(s: GameState<LilyLeapG>, node: NodeId): string[] {
  return entitiesIn(s.table, ids.pad(node)).map((e) => e.id);
}

const types = (r: ReturnType<typeof take>) => r.events.map((e) => e.type);

describe('cracked pads', () => {
  it('first landing on a2 does not sink it', () => {
    const r = take(scenario({ dice: { green: 2 } }), 'green', ['a1', 'a2']);
    expect(r.state.g.sunk).toEqual([]);
    expect(r.state.g.landings['a2']).toBe(1);
    expect(stack(r.state, 'a2')).toEqual(['frog:green']);
  });

  it('second landing sinks a2 and washes the stack back onto a1 in order', () => {
    const s = scenario({
      pads: { a1: ['green'], a2: ['blue', 'red'] },
      dice: { green: 1 },
      landings: { a2: 1 },
    });
    const r = take(s, 'green', ['a2']);
    expect(r.state.g.sunk).toEqual(['a2']);
    expect(stack(r.state, 'a2')).toEqual([]);
    expect(stack(r.state, 'a1')).toEqual(['frog:blue', 'frog:red', 'frog:green']);
    const sank = r.events.find((e) => e.type === 'PadSank');
    expect(sank).toMatchObject({ node: 'a2' });
    const washed = r.events.find((e) => e.type === 'StackWashedBack');
    expect(washed).toMatchObject({ from: 'a2', to: 'a1' });
    expect(r.state.g.landings['a1']).toBeUndefined();
  });

  it('after a2 sank, value 1 from a1 goes to a3', () => {
    const s = scenario({ pads: { a1: ['green'] }, dice: { green: 1 }, sunk: ['a2'] });
    expect(legalPaths(s, 'green')).toEqual([['a3']]);
  });

  it('back from a3 with a2 sunk goes to a1', () => {
    const s = scenario({ pads: { a3: ['green'] }, dice: { green: -1 }, sunk: ['a2'] });
    expect(legalPaths(s, 'green')).toEqual([['a1']]);
  });
});

describe('dice reroll', () => {
  it('rerolls all 5 dice once the pool is down to 2', () => {
    const s = scenario({
      pads: { a1: ['green'] },
      dice: { green: 1 },
      used: ['blue', 'yellow'],
      forcedRolls: [0, 1, 2, 3, 4],
    });
    const r = take(s, 'green', ['a2']);
    expect(entitiesIn(r.state.table, ids.POOL)).toHaveLength(5);
    expect(entitiesIn(r.state.table, ids.USED)).toHaveLength(0);
    const rolled = r.events.find((e) => e.type === 'DiceRolled') as
      | { values: Record<string, number> }
      | undefined;
    expect(rolled?.values).toEqual({ green: 1, blue: 1, yellow: 2, red: 2, purple: 3 });
  });

  it('does not reroll when 3 dice remain', () => {
    const s = scenario({ pads: { a1: ['green'] }, dice: { green: 1 }, used: ['blue'] });
    const r = take(s, 'green', ['a2']);
    expect(entitiesIn(r.state.table, ids.POOL)).toHaveLength(3);
    expect(types(r)).not.toContain('DiceRolled');
  });
});
