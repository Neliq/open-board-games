import type { GameState } from './game.js';
import type { Entity, PlayerId, Zone } from './types.js';

function hiddenFrom(z: Zone, viewer: PlayerId | 'spectator'): boolean {
  if (z.visibility === 'public') return false;
  if (z.visibility === 'hidden') return true;
  return z.owner !== viewer || viewer === 'spectator';
}

/**
 * Returns a copy of `s` where entities in zones the viewer cannot see are replaced
 * by opaque placeholders. Entity ids and zone order are preserved.
 */
export function redactForViewer<G>(
  s: GameState<G>,
  viewer: PlayerId | 'spectator',
): GameState<G> {
  const entities: Record<string, Entity> = { ...s.table.entities };
  for (const z of Object.values(s.table.zones)) {
    if (!hiddenFrom(z, viewer)) continue;
    for (const id of z.entities) {
      entities[id] = { id, type: 'hidden', props: {} };
    }
  }
  return { ...s, table: { ...s.table, entities } };
}
