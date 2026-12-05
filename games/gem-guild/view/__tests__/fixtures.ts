import { applyMove, createScenarioMatch, type GameEvent, type GameState, type MoveRequest, type PlayerId } from '@obg/engine';
import { arrange, gemGuild, type Arrangement, type GemGuildG } from '../../src';

export type S = GameState<GemGuildG>;

/** A seeded table rearranged as asked; the first seat moves unless `current` says otherwise. */
export function table(a: Arrangement = {}, players: PlayerId[] = ['p0', 'p1']): S {
  return createScenarioMatch<GemGuildG>(gemGuild, { id: 'view', players, seed: 3, setup: (d) => arrange(d, a) });
}

export const viewOf = (s: S, viewer: PlayerId | 'spectator'): S => gemGuild.playerView!(s, viewer);
/** What the player to move sees. */
export const own = (s: S): S => viewOf(s, s.ctx.currentPlayer);

/**
 * Plays `req` for the player to move. `before`/`pending` are what a table showing `viewer`'s view
 * gets: the pre-move view and the batch to animate.
 */
export function play(s: S, req: MoveRequest, viewer: PlayerId | 'spectator' = s.ctx.currentPlayer) {
  const r = applyMove(gemGuild, s, s.ctx.currentPlayer, req);
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  const events: GameEvent[] = r.events;
  return { state: r.state, events, before: viewOf(s, viewer), pending: { events, next: viewOf(r.state, viewer) } };
}
