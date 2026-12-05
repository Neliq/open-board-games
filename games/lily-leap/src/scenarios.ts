import { EngineError, moveEntities } from '@obg/engine';
import type { GameState, PlayerId, Scenario } from '@obg/engine';
import type { DieProps } from '@obg/components/dice';
import type { NodeId } from '@obg/components/boards/graph';
import { FROG_COLORS, ids, type FrogColor } from './constants';
import type { LilyLeapG } from './state';

export const SCENARIO_PLAYERS = ['p0', 'p1'] as const;

export interface Arrangement {
  /** bottom → top; unlisted frogs stay on the bank */
  stacks?: Partial<Record<NodeId, FrogColor[]>>;
  /** die value (−1 = ↩); sets faceIndex to the first face with that value */
  dice?: Partial<Record<FrogColor, number>>;
  /** dice not listed move to USED */
  pool?: FrogColor[];
  /** re-deals role entities; unassigned colors go to UNUSED_ROLES */
  roles?: Partial<Record<PlayerId, FrogColor>>;
  /** whose turn it is; the engine's turn order continues from here */
  current?: PlayerId;
  landings?: Partial<Record<NodeId, number>>;
  sunk?: NodeId[];
}

/** Rearranges a freshly set-up Lily Leap state (call from a Scenario `setup`). */
export function arrange(draft: GameState<LilyLeapG>, a: Arrangement): void {
  const t = draft.table;

  for (const [node, colors] of Object.entries(a.stacks ?? {})) {
    if (!colors?.length) continue;
    moveEntities(t, colors.map(ids.frog), ids.pad(node));
  }

  for (const [color, value] of Object.entries(a.dice ?? {}) as [FrogColor, number][]) {
    const die = t.entities[ids.die(color)];
    if (!die) throw new EngineError(`Unknown die: ${color}`);
    const props = die.props as DieProps;
    const i = props.faces.indexOf(value);
    if (i < 0) throw new EngineError(`Die ${color} has no face ${value}`);
    props.faceIndex = i;
  }

  if (a.pool) {
    for (const color of FROG_COLORS) {
      const die = ids.die(color);
      const want = a.pool.includes(color) ? ids.POOL : ids.USED;
      const zone = t.zones[ids.POOL]?.entities.includes(die) ? ids.POOL : ids.USED;
      if (zone !== want) moveEntities(t, [die], want);
    }
  }

  if (a.roles) {
    const ownerOf = new Map<FrogColor, PlayerId>();
    for (const [p, c] of Object.entries(a.roles) as [PlayerId, FrogColor][]) ownerOf.set(c, p);
    for (const color of FROG_COLORS) {
      const owner = ownerOf.get(color);
      moveEntities(t, [ids.role(color)], owner === undefined ? ids.UNUSED_ROLES : ids.secret(owner));
    }
  }

  if (a.current !== undefined) {
    if (!draft.ctx.players.includes(a.current)) throw new EngineError(`Unknown player: ${a.current}`);
    draft.ctx.currentPlayer = a.current;
  }
  if (a.landings) Object.assign(draft.g.landings, a.landings);
  if (a.sunk) draft.g.sunk = [...a.sunk];
}

export type LilyLeapScenarioId =
  | 'setup'
  | 'first-hop'
  | 'carry-stack'
  | 'fork'
  | 'crack-sink'
  | 'back-die'
  | 'reach-lotus';

const players = [...SCENARIO_PLAYERS];
const ROLES = { p0: 'green', p1: 'red' } as const satisfies Partial<Record<PlayerId, FrogColor>>;

const sc = (
  id: LilyLeapScenarioId,
  a: Arrangement,
  script: Scenario<LilyLeapG>['script'] = [],
): Scenario<LilyLeapG> => ({
  id,
  players,
  setup: (draft) => arrange(draft, { roles: ROLES, current: 'p0', ...a }),
  script,
});

const take = (player: PlayerId, color: FrogColor, path: NodeId[]) => ({
  player,
  move: 'takeDie',
  payload: { color, path },
});

export const lilyLeapScenarios: Record<LilyLeapScenarioId, Scenario<LilyLeapG>> = {
  // Fresh table: five frogs on the bank, five dice in the pool, no moves.
  setup: sc('setup', { dice: { green: 1, blue: 2, yellow: 3, red: 1, purple: -1 } }),
  // Blue die shows 1: the blue frog hops from the bank onto the first pad.
  'first-hop': sc('first-hop', { dice: { blue: 1 } }, [take('p0', 'blue', ['a1'])]),
  // Red (with blue riding on top) takes a 2 from a1: yellow, beneath red, stays behind, and the
  // pair lands on top of green, already waiting on a3. The path crosses cracked a2 without landing.
  'carry-stack': sc(
    'carry-stack',
    { stacks: { a1: ['yellow', 'red', 'blue'], a3: ['green'] }, dice: { red: 2 } },
    [take('p0', 'red', ['a2', 'a3'])],
  ),
  // Green on the fork pad a3 takes a 2 and chooses the upper channel (x1, x2).
  fork: sc('fork', { stacks: { a3: ['green'] }, dice: { green: 2 } }, [
    take('p0', 'green', ['x1', 'x2']),
  ]),
  // a2 is cracked and already landed on once: green's 1 from a1 is the 2nd landing,
  // so a2 sinks and both frogs wash back to a1.
  'crack-sink': sc(
    'crack-sink',
    { stacks: { a1: ['green'], a2: ['blue'] }, landings: { a2: 1 }, dice: { green: 1 } },
    [take('p0', 'green', ['a2'])],
  ),
  // Blue (with yellow riding on top) is on the first pad and takes the back die: both hop back to
  // the bank, where they un-stack.
  'back-die': sc('back-die', { stacks: { a1: ['blue', 'yellow'] }, dice: { blue: -1 } }, [
    take('p0', 'blue', ['bank']),
  ]),
  // Green (p0's secret frog) is on d3; a 1 reaches the Lotus and the mover wins.
  'reach-lotus': sc('reach-lotus', { stacks: { d3: ['green'] }, dice: { green: 1 } }, [
    take('p0', 'green', ['lotus']),
  ]),
};
