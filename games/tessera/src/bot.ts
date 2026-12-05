import { EngineError, type GameState, type MoveRequest, type PlayerId, type Rng } from '@obg/engine';
import { cellsOf, handOf, inBounds, openings, ownerAt, placements } from './queries';
import { SHAPE_IDS, type Cell } from './shapes';
import type { PlacePayload, TesseraG } from './state';

const DIAGONALS: Cell[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const EDGES: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x: number, y: number) => `${x},${y}`;

/**
 * How good a placement looks: big tiles first, new corners to grow from, rivals' openings covered,
 * and, while the tray is still full, a reach towards the middle of the board.
 */
function rate(g: TesseraG, p: PlayerId, pl: PlacePayload, rivalOpenings: Set<string>, centre: number): number {
  const cells = cellsOf(pl);
  const mine = new Set(cells.map(([x, y]) => key(x, y)));
  const ownAfter = (x: number, y: number) => mine.has(key(x, y)) || ownerAt(g, x, y) === p;

  // Bare squares that would become corners for this player's later tiles.
  const fresh = new Set<string>();
  for (const [x, y] of cells) {
    for (const [dx, dy] of DIAGONALS) {
      const nx = x + dx;
      const ny = y + dy;
      if (!inBounds(g, nx, ny) || ownerAt(g, nx, ny) !== null || mine.has(key(nx, ny))) continue;
      if (EDGES.some(([ex, ey]) => ownAfter(nx + ex, ny + ey))) continue;
      fresh.add(key(nx, ny));
    }
  }
  const blocked = cells.filter(([x, y]) => rivalOpenings.has(key(x, y))).length;
  const early = Math.max(0, handOf(g, p).length - 14);
  const reach = cells.reduce((d, [x, y]) => d + Math.hypot(x - centre, y - centre), 0) / cells.length;
  return cells.length * 4 + fresh.size * 1.2 + blocked * 1.8 - early * reach * 0.12;
}

/**
 * Easy bot: rates every legal placement and plays one of the best, picked by the bot's own `rng`
 * (never `s.ctx.rng`). Large tiles go first; ties between equally rated placements are broken at random.
 */
export function chooseBotMove(s: GameState<TesseraG>, player: PlayerId, rng: Rng): MoveRequest {
  const { g } = s;
  const legal = placements(g, player);
  if (legal.length === 0) throw new EngineError('No legal moves for bot');
  const rivalOpenings = new Set(
    s.ctx.players.filter((q) => q !== player && !g.out.includes(q)).flatMap((q) => openings(g, q).map(([x, y]) => key(x, y))),
  );
  const centre = (g.size - 1) / 2;
  // Later tiles in the tray order (the awkward pentominoes) win ties of size.
  const rated = legal.map((pl) => ({ pl, v: rate(g, player, pl, rivalOpenings, centre) + SHAPE_IDS.indexOf(pl.piece) * 0.01 }));
  const top = Math.max(...rated.map((r) => r.v));
  // Anything within half a point of the best is fair game, so two bots do not mirror each other.
  return { move: 'place', payload: rng.pick(rated.filter((r) => r.v > top - 0.5).map((r) => r.pl)) };
}
