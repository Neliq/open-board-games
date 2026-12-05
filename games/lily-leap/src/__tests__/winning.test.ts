import { describe, expect, it } from 'vitest';
import {
  applyMove,
  createMatch,
  createScenarioMatch,
  moveEntities,
  type GameState,
  type PlayerId,
} from '@obg/engine';
import type { DieProps } from '@obg/components/dice';
import type { NodeId } from '@obg/components/boards/graph';
import { DIE_FACES, ids, type FrogColor } from '../constants';
import type { LilyLeapG } from '../state';
import { lilyLeap } from '../definition';
import { ownerOf, rolesOf } from '../winning';

interface Placement {
  roles: Partial<Record<PlayerId, FrogColor>>;
  pads?: Record<NodeId, FrogColor[]>;
  dice?: Partial<Record<FrogColor, number>>;
}

function scenario(p: Placement): GameState<LilyLeapG> {
  return createScenarioMatch<LilyLeapG>(lilyLeap, {
    id: 'winning',
    players: ['p1', 'p2', 'p3'],
    seed: 7,
    setup: (draft) => {
      const roleIds = (['green', 'blue', 'yellow', 'red', 'purple'] as FrogColor[]).map(ids.role);
      moveEntities(draft.table, roleIds, ids.UNUSED_ROLES);
      for (const [player, color] of Object.entries(p.roles)) {
        moveEntities(draft.table, [ids.role(color!)], ids.secret(player));
      }
      for (const [node, colors] of Object.entries(p.pads ?? {})) {
        moveEntities(draft.table, colors.map(ids.frog), ids.pad(node));
      }
      for (const [color, value] of Object.entries(p.dice ?? {})) {
        const die = draft.table.entities[ids.die(color as FrogColor)];
        (die!.props as DieProps).faceIndex = (DIE_FACES as readonly number[]).indexOf(value);
      }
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

describe('winning', () => {
  it('ownerOf finds the secret zone holding the role', () => {
    const s = scenario({ roles: { p1: 'green', p2: 'blue' } });
    expect(ownerOf(s.table, 'green')).toBe('p1');
    expect(ownerOf(s.table, 'blue')).toBe('p2');
    expect(ownerOf(s.table, 'red')).toBeUndefined();
  });

  it('owned mover carrying others wins alone, with no reroll or turn change', () => {
    const s = scenario({
      roles: { p1: 'green', p2: 'blue' },
      pads: { d3: ['blue', 'green'] },
      dice: { green: 1 },
    });
    const turn = s.ctx.turn;
    const r = take(s, 'green', ['lotus']);
    expect(r.state.ctx.gameover).toEqual({ winners: ['p1'], reason: 'mover' });
    expect(r.state.ctx.turn).toBe(turn);
    expect(r.events.map((e) => e.type)).not.toContain('TurnEnded');
    expect(r.events.find((e) => e.type === 'GameWon')).toMatchObject({
      winners: ['p1'],
      mover: 'green',
    });
  });

  it('unowned mover: the closest owned frog wins', () => {
    const s = scenario({
      roles: { p1: 'green', p2: 'blue' },
      pads: { d3: ['yellow'], c1: ['green'], a1: ['blue'] },
      dice: { yellow: 1 },
    });
    const r = take(s, 'yellow', ['lotus']);
    expect(r.state.ctx.gameover?.winners).toEqual(['p1']);
  });

  it('unowned mover carrying an owned rider onto the lotus: the rider owner wins', () => {
    const s = scenario({
      roles: { p1: 'green', p2: 'blue' },
      pads: { d3: ['yellow', 'green'] },
      dice: { yellow: 1 },
    });
    const r = take(s, 'yellow', ['lotus']);
    expect(r.state.ctx.gameover).toEqual({ winners: ['p1'], reason: 'closest' });
  });

  it('same-pad tie: the owner of the top frog wins', () => {
    const s = scenario({
      roles: { p1: 'green', p2: 'blue' },
      pads: { d3: ['yellow'], c1: ['green', 'blue'] },
      dice: { yellow: 1 },
    });
    const r = take(s, 'yellow', ['lotus']);
    expect(r.state.ctx.gameover?.winners).toEqual(['p2']);
  });

  it('different-pad tie: both owners share, in player order', () => {
    const s = scenario({
      roles: { p2: 'green', p1: 'blue' },
      pads: { d3: ['yellow'], x3: ['green'], y4: ['blue'] },
      dice: { yellow: 1 },
    });
    const r = take(s, 'yellow', ['lotus']);
    expect(r.state.ctx.gameover).toEqual({ winners: ['p1', 'p2'], reason: 'shared' });
  });

  it('owned frogs both on the bank share the win', () => {
    const s = scenario({
      roles: { p1: 'green', p3: 'blue' },
      pads: { d3: ['yellow'] },
      dice: { yellow: 1 },
    });
    const r = take(s, 'yellow', ['lotus']);
    expect(r.state.ctx.gameover?.winners).toEqual(['p1', 'p3']);
  });

  it('[RF 2] moves after a win are rejected with "game over"', () => {
    const s = scenario({
      roles: { p1: 'green' },
      pads: { d3: ['green'] },
      dice: { green: 1 },
    });
    const won = take(s, 'green', ['lotus']).state;
    const r = applyMove(lilyLeap, won, won.ctx.currentPlayer, {
      move: 'takeDie',
      payload: { color: 'blue', path: ['a1'] },
    });
    expect(r).toEqual({ ok: false, kind: 'illegal', error: 'game over' });
  });

  it('after game over, RolesRevealed lists all roles', () => {
    const s = scenario({
      roles: { p1: 'green', p2: 'blue', p3: 'red' },
      pads: { d3: ['green'] },
      dice: { green: 1 },
    });
    const r = take(s, 'green', ['lotus']);
    expect(r.events.find((e) => e.type === 'RolesRevealed')).toMatchObject({
      roles: { p1: 'green', p2: 'blue', p3: 'red' },
    });
  });
});

describe('player view', () => {
  it('[RF 5] shows a player only their own role; spectator sees none', () => {
    const s = scenario({ roles: { p1: 'green', p2: 'blue' } });
    const json = (v: PlayerId | 'spectator') => JSON.stringify(lilyLeap.playerView!(s, v));
    const p1 = json('p1');
    const p1State = lilyLeap.playerView!(s, 'p1');
    expect(p1State.table.entities[ids.role('green')]?.type).toBe('role');
    expect(p1State.table.entities[ids.role('blue')]).toBeUndefined();
    expect(p1State.table.zones[ids.secret('p2')]?.entities).toEqual(['hidden:secret:p2:0']);
    const spec = lilyLeap.playerView!(s, 'spectator');
    for (const c of ['green', 'blue', 'red']) {
      expect(spec.table.entities[ids.role(c as FrogColor)]).toBeUndefined();
    }
    expect(json('spectator')).not.toContain('"type":"role"');
    expect(p1.match(/"type":"role"/g)).toHaveLength(1);
  });
});

describe('player view secrecy', () => {
  it('a viewer sees exactly their own role id and no seed, for all seeds, seats and player counts', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (let k = 2; k <= 5; k++) {
        const players = Array.from({ length: k }, (_, i) => `p${i + 1}`);
        const s = createMatch(lilyLeap, { players, seed });
        for (const viewer of [...players, 'spectator'] as const) {
          const v = lilyLeap.playerView!(s, viewer);
          const json = JSON.stringify(v);
          const seen = new Set(json.match(/role:[a-z]+/g) ?? []);
          const own = viewer === 'spectator' ? undefined : ownerColor(s, viewer);
          expect(seen, `seed ${seed} k ${k} ${viewer}`).toEqual(
            new Set(own === undefined ? [] : [ids.role(own)]),
          );
          expect(v.ctx.rng).toEqual({ kind: 'redacted' });
          expect(json).not.toContain('seed');
          expect(json).not.toContain('cursor');
        }
      }
    }
  });

  it('[I3] reveals every role to every viewer after game over', () => {
    const s = scenario({
      roles: { p1: 'green', p2: 'blue', p3: 'red' },
      pads: { d3: ['green'] },
      dice: { green: 1 },
    });
    const won = take(s, 'green', ['lotus']).state;
    for (const viewer of ['p1', 'p2', 'p3', 'spectator'] as const) {
      const v = lilyLeap.playerView!(won, viewer);
      expect(rolesOf(v.table)).toEqual({ p1: 'green', p2: 'blue', p3: 'red' });
      expect(v.ctx.rng).toEqual({ kind: 'redacted' });
    }
  });
});

function ownerColor(s: GameState<LilyLeapG>, p: PlayerId): FrogColor | undefined {
  return (['green', 'blue', 'yellow', 'red', 'purple'] as FrogColor[]).find(
    (c) => ownerOf(s.table, c) === p,
  );
}
