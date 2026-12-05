import { cornersOf, edgesOf } from '@obg/components/boards/hex';
import { applyMove, createScenarioMatch, type GameEvent, type GameState, type MoveRequest, type PlayerId } from '@obg/engine';
import { arrange, cloudwrights, type Arrangement, type CloudwrightsG } from '../../src';

export type S = GameState<CloudwrightsG>;

/** Corners and edges of the centre tile, in DIRECTIONS order: edge i runs from corner i-1 to corner i. */
export const C = cornersOf({ q: 0, r: 0 });
export const E = edgesOf({ q: 0, r: 0 });

/** A seeded table rearranged as asked. */
export function table(a: Arrangement = {}, players: PlayerId[] = ['p0', 'p1']): S {
  return createScenarioMatch<CloudwrightsG>(cloudwrights, { id: 'view', players, seed: 3, setup: (d) => arrange(d, a) });
}

/** p0 to act, mid-game: a camp and a bridge each, dice already thrown. */
export function midGame(a: Arrangement = {}, players: PlayerId[] = ['p0', 'p1']): S {
  return table(
    {
      phase: 'act',
      current: 'p0',
      dice: [2, 5],
      buildings: { [C[0]!]: { owner: 'p0', kind: 'camp' }, [C[3]!]: { owner: 'p1', kind: 'camp' } },
      bridges: { [E[1]!]: 'p0', [E[4]!]: 'p1' },
      ...a,
    },
    players,
  );
}

export const viewOf = (s: S, viewer: PlayerId | 'spectator'): S => cloudwrights.playerView!(s, viewer);

/** Plays `req` for `player`; `before`/`pending` are what a table showing `viewer`'s view gets. */
export function play(s: S, player: PlayerId, req: MoveRequest, viewer: PlayerId | 'spectator' = player) {
  const r = applyMove(cloudwrights, s, player, req);
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  const events: GameEvent[] = r.events;
  return { state: r.state, events, before: viewOf(s, viewer), pending: { events, next: viewOf(r.state, viewer) } };
}

export const legal = (s: S, player: PlayerId, r: MoveRequest) => applyMove(cloudwrights, s, player, r).ok;
