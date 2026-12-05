import type { GameState } from './game.js';
import type { Entity, PlayerId, Zone } from './types.js';

function hiddenFrom(z: Zone, viewer: PlayerId | 'spectator'): boolean {
  if (z.visibility === 'public') return false;
  if (z.visibility === 'hidden') return true;
  return z.owner !== viewer || viewer === 'spectator';
}

/**
 * Returns a copy of `s` for `viewer`: entities in zones the viewer cannot see are replaced
 * by opaque placeholders with viewer-stable ids (`hidden:<zoneId>:<index>`), so neither the
 * original ids nor their props leak; zone order and size are preserved. `ctx.rng` is
 * replaced by `{ kind: 'redacted' }` so seeds cannot be used to rebuild secrets or predict rolls.
 */
export function redactForViewer<G>(
  s: GameState<G>,
  viewer: PlayerId | 'spectator',
): GameState<G> {
  const entities: Record<string, Entity> = { ...s.table.entities };
  const zones: Record<string, Zone> = {};
  for (const [zoneId, z] of Object.entries(s.table.zones)) {
    if (!hiddenFrom(z, viewer)) {
      zones[zoneId] = z;
      continue;
    }
    const ids = z.entities.map((original, i) => {
      delete entities[original];
      return `hidden:${zoneId}:${i}`;
    });
    ids.forEach((id) => {
      entities[id] = { id, type: 'hidden', props: {} };
    });
    zones[zoneId] = { ...z, entities: ids };
  }
  return { ...s, table: { entities, zones }, ctx: { ...s.ctx, rng: { kind: 'redacted' } } };
}
