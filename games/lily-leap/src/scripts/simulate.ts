import { applyMove, createMatch, createRng, type GameState } from '@obg/engine';
import { chooseBotMove } from '../bot';
import { FROG_COLORS, type FrogColor } from '../constants';
import { lilyLeap } from '../definition';
import type { LilyLeapG } from '../state';
import { ownerOf } from '../winning';

// Minimal ambient declarations: the package has no Node typings.
declare const process: { argv: string[] };
declare const console: { log(msg: string): void };

const MAX_TURNS = 500;

function parseGames(argv: string[]): number {
  const i = argv.indexOf('--games');
  const n = i >= 0 ? Number(argv[i + 1]) : 1000;
  return Number.isInteger(n) && n > 0 ? n : 1000;
}

const games = parseGames(process.argv.slice(2));
let unfinished = 0;
let sharedWins = 0;
let sunkTotal = 0;
const turns: number[] = [];
const seatWins: Record<number, number[]> = {};
const seatGames: Record<number, number> = {};
const colorWins = Object.fromEntries(FROG_COLORS.map((c) => [c, 0])) as Record<FrogColor, number>;
let totalWinners = 0;

for (let i = 1; i <= games; i++) {
  const k = 2 + ((i - 1) % 4);
  const players = Array.from({ length: k }, (_, j) => `p${j + 1}`);
  let s: GameState<LilyLeapG> = createMatch(lilyLeap, { players, seed: i });
  const rng = createRng({ kind: 'seeded', seed: 1_000_000 + i, cursor: 0 });
  while (!s.ctx.gameover && s.ctx.turn < MAX_TURNS) {
    const p = s.ctx.currentPlayer;
    const r = applyMove(lilyLeap, s, p, chooseBotMove(s, p, rng));
    if (!r.ok) throw new Error(`game ${i}: ${r.error}`);
    s = r.state;
  }
  if (!s.ctx.gameover) {
    unfinished++;
    continue;
  }
  turns.push(s.ctx.turn);
  sunkTotal += s.g.sunk.length;
  const winners = s.ctx.gameover.winners;
  if (winners.length > 1) sharedWins++;
  seatGames[k] = (seatGames[k] ?? 0) + 1;
  const sw = (seatWins[k] ??= Array.from({ length: k }, () => 0));
  for (const w of winners) {
    const idx = players.indexOf(w);
    sw[idx] = (sw[idx] ?? 0) + 1;
    totalWinners++;
    for (const c of FROG_COLORS) if (ownerOf(s.table, c) === w) colorWins[c]++;
  }
}

const finished = turns.length;
const sorted = [...turns].sort((a, b) => a - b);
const avg = finished ? turns.reduce((a, b) => a + b, 0) / finished : 0;
const median = finished ? sorted[Math.floor(finished / 2)]! : 0;
const max = finished ? sorted[finished - 1]! : 0;
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

console.log(`games: ${games}`);
console.log(`unfinished: ${unfinished}`);
console.log(`average turns: ${avg.toFixed(2)}  median: ${median}  max: ${max}`);

let worst = 0;
let worstLabel = '';
for (const k of Object.keys(seatWins).map(Number).sort()) {
  const row = seatWins[k]!.map((w, idx) => {
    const share = w / seatGames[k]!;
    const ratio = share * k;
    if (ratio > worst) {
      worst = ratio;
      worstLabel = `${k}p seat ${idx + 1}`;
    }
    return `s${idx + 1}=${pct(share)}(x${ratio.toFixed(2)})`;
  });
  console.log(`seat win share, ${k} players (fair ${pct(1 / k)}, ${seatGames[k]} games): ${row.join(' ')}`);
}
console.log(`worst seat ratio: ${worst.toFixed(2)} (${worstLabel})`);
console.log(
  `win share per frog color: ${FROG_COLORS.map((c) => `${c}=${pct(totalWinners ? colorWins[c] / totalWinners : 0)}`).join(' ')}`,
);
console.log(`shared wins: ${pct(finished ? sharedWins / finished : 0)}`);
console.log(`average sunk pads at end: ${(finished ? sunkTotal / finished : 0).toFixed(2)}`);
