import { actorOf, applyMove, createMatch, createRng, type GameState, type PlayerId } from '@obg/engine';
import { chooseBotMove } from '../bot';
import { cloudwrights } from '../definition';
import type { CloudwrightsG } from '../state';

// Minimal ambient declaration: the package has no Node typings.
declare const process: { argv: string[] } | undefined;

const MAX_TURNS = 600;
/** Moves one turn may take before the simulation calls it a stall. */
const MAX_MOVES_PER_TURN = 300;

/**
 * Plays one all-bot game: seats p0..p(n-1), the bots' rng seeded from the game seed. Stops at the
 * end of the game or when `maxTurns` turns have started (winner null).
 */
export function simulate(o: { players: number; seed: number; maxTurns?: number }): { winner: PlayerId | null; turns: number } {
  const maxTurns = o.maxTurns ?? MAX_TURNS;
  const players = Array.from({ length: o.players }, (_, i) => `p${i}`);
  let s: GameState<CloudwrightsG> = createMatch(cloudwrights, { players, seed: o.seed });
  const rng = createRng({ kind: 'seeded', seed: 1_000_000 + o.seed, cursor: 0 });
  let turn = s.ctx.turn;
  let moves = 0;
  while (!s.ctx.gameover && s.ctx.turn < maxTurns) {
    const p = actorOf(s.ctx);
    const r = applyMove(cloudwrights, s, p, chooseBotMove(s, p, rng));
    if (!r.ok) throw new Error(`seed ${o.seed}: ${r.error}`);
    s = r.state;
    moves = s.ctx.turn === turn ? moves + 1 : 0;
    turn = s.ctx.turn;
    if (moves > MAX_MOVES_PER_TURN) throw new Error(`seed ${o.seed}: turn ${turn} stalled`);
  }
  return { winner: s.ctx.gameover?.winners[0] ?? null, turns: s.ctx.turn };
}

/** `tsx src/scripts/simulate.ts [--games N]`: plays N games over 2–4 seats and prints turn stats. */
function main(argv: string[]): void {
  const i = argv.indexOf('--games');
  const n = i >= 0 && Number(argv[i + 1]) > 0 ? Math.floor(Number(argv[i + 1])) : 300;
  const turns: number[] = [];
  const wins: Record<string, number> = {};
  let unfinished = 0;
  for (let g = 1; g <= n; g++) {
    const players = 2 + ((g - 1) % 3);
    const r = simulate({ players, seed: g });
    if (r.winner === null) {
      unfinished++;
      continue;
    }
    turns.push(r.turns);
    const key = `${players}p ${r.winner}`;
    wins[key] = (wins[key] ?? 0) + 1;
  }
  const sorted = [...turns].sort((a, b) => a - b);
  const avg = turns.reduce((a, b) => a + b, 0) / Math.max(1, turns.length);
  console.log(`games: ${n}  unfinished: ${unfinished}`);
  console.log(`turns: average ${avg.toFixed(1)}  median ${sorted[sorted.length >> 1] ?? 0}  max ${sorted.at(-1) ?? 0}`);
  console.log(`wins by seat: ${Object.entries(wins).sort().map(([k, v]) => `${k}=${v}`).join(' ')}`);
}

if (typeof process !== 'undefined' && process.argv[1]?.endsWith('simulate.ts')) main(process.argv.slice(2));
