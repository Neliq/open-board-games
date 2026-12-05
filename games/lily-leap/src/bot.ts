import {
  EngineError,
  enumerateLegal,
  type GameState,
  type MoveRequest,
  type PlayerId,
  type Rng,
} from '@obg/engine';
import { FROG_COLORS, ids } from './constants';
import { lilyLeap } from './definition';
import type { LilyLeapG } from './state';

function ownColor(s: GameState<LilyLeapG>, player: PlayerId) {
  const zone = s.table.zones[ids.secret(player)];
  return FROG_COLORS.find((c) => zone?.entities.includes(ids.role(c)));
}

/**
 * Easy bot: half the time it plays one of its own color's moves (if any),
 * otherwise any legal move. `rng` is the bot's own stream, never `s.ctx.rng`.
 */
export function chooseBotMove(s: GameState<LilyLeapG>, player: PlayerId, rng: Rng): MoveRequest {
  const legal = enumerateLegal(lilyLeap, s, player);
  if (legal.length === 0) throw new EngineError('No legal moves for bot');
  const color = ownColor(s, player);
  const own = legal.filter((m) => (m.payload as { color?: string }).color === color);
  const pool = rng.int(0, 1) === 0 && own.length > 0 ? own : legal;
  return pool[rng.int(0, pool.length - 1)]!;
}
