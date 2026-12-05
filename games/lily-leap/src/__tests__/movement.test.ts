import { describe, expect, it } from 'vitest';
import {
  applyMove,
  createMatch,
  createScenarioMatch,
  entitiesIn,
  moveEntities,
  type GameState,
} from '@obg/engine';
import type { DieProps } from '@obg/components/dice';
import type { NodeId } from '@obg/components/boards/graph';
import { DIE_FACES, FROG_COLORS, ids, type FrogColor } from '../constants';
import { BOARDS } from '../board';
import type { LilyLeapG } from '../state';
import { lilyLeap } from '../definition';
import { frogNode, legalPaths } from '../movement';

const PLAYERS = ['p1', 'p2', 'p3'];

interface Placement {
  /** pad node -> colors bottom to top */
  pads?: Record<NodeId, FrogColor[]>;
  /** die color -> forced value */
  dice?: Partial<Record<FrogColor, number>>;
  /** dice to move from pool to used */
  used?: FrogColor[];
}

function scenario(p: Placement): GameState<LilyLeapG> {
  return createScenarioMatch<LilyLeapG>(lilyLeap, {
    id: 'movement',
    players: PLAYERS,
    seed: 7,
    setup: (draft) => {
      for (const [node, colors] of Object.entries(p.pads ?? {})) {
        moveEntities(draft.table, colors.map(ids.frog), ids.pad(node));
      }
      for (const [color, value] of Object.entries(p.dice ?? {})) {
        const die = draft.table.entities[ids.die(color as FrogColor)];
        (die!.props as DieProps).faceIndex = (DIE_FACES as readonly number[]).indexOf(value);
      }
      if (p.used) moveEntities(draft.table, p.used.map(ids.die), ids.USED);
    },
  });
}

function take(s: GameState<LilyLeapG>, color: string, path: string[]) {
  return applyMove(lilyLeap, s, s.ctx.currentPlayer, {
    move: 'takeDie',
    payload: { color, path },
  });
}

function stack(s: GameState<LilyLeapG>, node: NodeId): string[] {
  return entitiesIn(s.table, ids.pad(node)).map((e) => e.id);
}

function ok(r: ReturnType<typeof take>) {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
}

describe('lily leap setup', () => {
  it('places frogs on the bank, dice in the pool and assigns secret roles', () => {
    const s = createMatch<LilyLeapG>(lilyLeap, { players: PLAYERS, seed: 3 });
    expect(entitiesIn(s.table, ids.BANK).map((e) => e.id).sort()).toEqual(
      FROG_COLORS.map(ids.frog).sort(),
    );
    expect(entitiesIn(s.table, ids.POOL)).toHaveLength(5);
    expect(entitiesIn(s.table, ids.USED)).toHaveLength(0);
    for (const n of Object.keys(BOARDS.river.nodes)) {
      if (n === 'bank') continue;
      expect(s.table.zones[ids.pad(n)]).toMatchObject({ ordered: true, visibility: 'public' });
    }
    const assigned = PLAYERS.map((p) => {
      const z = s.table.zones[ids.secret(p)]!;
      expect(z).toMatchObject({ owner: p, visibility: 'owner' });
      expect(z.entities).toHaveLength(1);
      return z.entities[0];
    });
    expect(s.table.zones[ids.UNUSED_ROLES]).toMatchObject({ visibility: 'hidden' });
    expect(s.table.zones[ids.UNUSED_ROLES]!.entities).toHaveLength(2);
    expect(new Set([...assigned, ...s.table.zones[ids.UNUSED_ROLES]!.entities]).size).toBe(5);
    expect(s.g).toEqual({ landings: {}, sunk: [] });
  });
});

describe('lily leap movement', () => {
  it('first move from the bank with value 2 goes a1,a2 and lands alone on a2', () => {
    const s = scenario({ dice: { green: 2 } });
    expect(frogNode(s.table, 'green')).toBe('bank');
    expect(legalPaths(s, 'green')).toEqual([['a1', 'a2']]);
    const r = ok(take(s, 'green', ['a1', 'a2']));
    expect(stack(r.state, 'a2')).toEqual(['frog:green']);
    expect(frogNode(r.state.table, 'green')).toBe('a2');
    expect(entitiesIn(r.state.table, ids.BANK)).toHaveLength(4);
    expect(r.state.table.zones[ids.USED]!.entities).toEqual(['die:green']);
    expect(r.state.g.lastMover).toBe('green');
    expect(r.events).toEqual([
      { type: 'DieTaken', color: 'green', value: 2 },
      { type: 'GroupMoved', frogs: ['frog:green'], from: 'bank', path: ['a1', 'a2'] },
      { type: 'TurnEnded', player: s.ctx.currentPlayer },
    ]);
    expect(r.state.ctx.currentPlayer).not.toBe(s.ctx.currentPlayer);
  });

  it('a moving frog carries the frogs on top of it', () => {
    const s = scenario({ pads: { a2: ['green', 'blue'], a3: ['red'] }, dice: { green: 1 } });
    const r = ok(take(s, 'green', ['a3']));
    expect(stack(r.state, 'a3')).toEqual(['frog:red', 'frog:green', 'frog:blue']);
    expect(stack(r.state, 'a2')).toEqual([]);
    expect(r.events[1]).toEqual({
      type: 'GroupMoved',
      frogs: ['frog:green', 'frog:blue'],
      from: 'a2',
      path: ['a3'],
    });
  });

  it('moving the top frog leaves the frogs beneath it', () => {
    const s = scenario({ pads: { a2: ['green', 'blue'] }, dice: { blue: 1 } });
    const r = ok(take(s, 'blue', ['a3']));
    expect(stack(r.state, 'a2')).toEqual(['frog:green']);
    expect(stack(r.state, 'a3')).toEqual(['frog:blue']);
  });

  it('landing on an occupied pad puts the group on top', () => {
    const s = scenario({ pads: { a1: ['red', 'yellow'], x2: ['purple', 'blue'] }, dice: { red: 3 } });
    const paths = legalPaths(s, 'red');
    expect(paths).toContainEqual(['a2', 'a3', 'x1']);
    const r = ok(take(s, 'red', ['a2', 'a3', 'x1']));
    expect(stack(r.state, 'x1')).toEqual(['frog:red', 'frog:yellow']);
    const s2 = scenario({ pads: { x1: ['red', 'yellow'], x2: ['purple', 'blue'] }, dice: { red: 1 } });
    const r2 = ok(take(s2, 'red', ['x2']));
    expect(stack(r2.state, 'x2')).toEqual(['frog:purple', 'frog:blue', 'frog:red', 'frog:yellow']);
  });

  it('the mover chooses the branch at a fork', () => {
    const s = scenario({ pads: { a3: ['green'] }, dice: { green: 1 } });
    expect(legalPaths(s, 'green')).toEqual([['x1'], ['y1']]);
    const r = ok(take(s, 'green', ['x1']));
    expect(stack(r.state, 'x1')).toEqual(['frog:green']);
  });

  it('↩ from the first pad returns the group to the bank, un-stacked', () => {
    const s = scenario({ pads: { a1: ['green', 'blue'] }, dice: { green: -1 } });
    expect(legalPaths(s, 'green')).toEqual([['bank']]);
    const r = ok(take(s, 'green', ['bank']));
    expect(stack(r.state, 'a1')).toEqual([]);
    expect(entitiesIn(r.state.table, ids.BANK).map((e) => e.id).sort()).toEqual(
      FROG_COLORS.map(ids.frog).sort(),
    );
    expect(r.events[0]).toEqual({ type: 'DieTaken', color: 'green', value: -1 });
  });

  it('↩ for a frog on the bank is legal with an empty path and moves nothing', () => {
    const s = scenario({ dice: { green: -1 } });
    expect(legalPaths(s, 'green')).toEqual([[]]);
    const r = ok(take(s, 'green', []));
    expect(entitiesIn(r.state.table, ids.BANK)).toHaveLength(5);
    expect(r.state.table.zones[ids.USED]!.entities).toEqual(['die:green']);
    expect(r.state.table.zones[ids.POOL]!.entities).not.toContain('die:green');
  });

  it('↩ at the merge c1 lets the mover choose x3 or y4', () => {
    const s = scenario({ pads: { c1: ['green'] }, dice: { green: -1 } });
    expect(legalPaths(s, 'green')).toEqual([['x3'], ['y4']]);
    const r = ok(take(s, 'green', ['y4']));
    expect(stack(r.state, 'y4')).toEqual(['frog:green']);
  });

  it('enumerates every pool die with every legal path', () => {
    const s = scenario({
      pads: { a3: ['green'] },
      dice: { green: 1, blue: 2 },
      used: ['yellow', 'red', 'purple'],
    });
    const payloads = lilyLeap.moves.takeDie.enumerate(s, s.ctx.currentPlayer);
    expect(payloads).toEqual(
      expect.arrayContaining([
        { color: 'green', path: ['x1'] },
        { color: 'green', path: ['y1'] },
        { color: 'blue', path: ['a1', 'a2'] },
      ]),
    );
    expect(payloads).toHaveLength(3);
  });

  it('rejects a forged path and leaves state unchanged', () => {
    const s = scenario({ dice: { green: 2 } });
    const before = JSON.stringify(s);
    const r = take(s, 'green', ['a3']);
    expect(r).toEqual({ ok: false, kind: 'illegal', error: 'illegal path' });
    expect(JSON.stringify(s)).toBe(before);
  });

  it('rejects a die that was already used', () => {
    const s = scenario({ dice: { green: 2 }, used: ['green'] });
    const before = JSON.stringify(s);
    expect(take(s, 'green', ['a1', 'a2'])).toEqual({ ok: false, kind: 'illegal', error: 'die not available' });
    expect(JSON.stringify(s)).toBe(before);
  });

  it('rejects an unknown color', () => {
    const s = scenario({});
    const r = take(s, 'orange', ['a1']);
    expect(r.ok).toBe(false);
  });
});
