import { EngineError } from '@obg/engine';
import type { PlayerId, Rng } from '@obg/engine';

export function assignRoles<R>(
  players: PlayerId[],
  roles: readonly R[],
  rng: Rng,
): Record<PlayerId, R> {
  if (roles.length < players.length) {
    throw new EngineError(`Not enough roles (${roles.length}) for ${players.length} players`);
  }
  const shuffled = rng.shuffle(roles);
  const out: Record<PlayerId, R> = {};
  players.forEach((p, i) => {
    out[p] = shuffled[i] as R;
  });
  return out;
}
