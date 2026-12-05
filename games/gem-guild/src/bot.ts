import { EngineError, enumerateLegal, type GameState, type MoveRequest, type PlayerId, type Rng } from '@obg/engine';
import { GEMS, GOLD, LEVELS, TOKEN_LIMIT, ids, type Gem, type Token } from './constants';
import { gemGuild } from './definition';
import type { BuyPayload, ReservePayload, TakeGemsPayload } from './moves';
import { bonusesOf, cardProps, inZone, marketCards, nobleProps, owed, paymentFor, tokensOf } from './queries';
import type { GemCost, GemGuildG, TokenCounts } from './state';
import { plus } from './turn';

type S = GameState<GemGuildG>;

/** Tokens still to collect to pay `due` holding `held` (gold stands in for any gem). */
function missing(due: GemCost, held: TokenCounts): number {
  let short = 0;
  for (const g of GEMS) short += Math.max(0, (due[g] ?? 0) - held[g]);
  return Math.max(0, short - held[GOLD]);
}

/**
 * What a new bonus of each colour is worth to `p`: a lot early on, less once its cards pile up,
 * more while a face-up noble still wants that colour.
 */
function bonusValues(s: S, p: PlayerId, bonuses: Record<Gem, number>): Record<Gem, number> {
  const base = Math.max(0.3, 1.2 - 0.1 * inZone(s, ids.tableau(p)).length);
  const needs = inZone(s, ids.NOBLES).map((n) => nobleProps(s, n).need);
  return Object.fromEntries(
    GEMS.map((g) => [g, base + (needs.some((need) => (need[g] ?? 0) > bonuses[g]) ? 0.5 : 0)]),
  ) as Record<Gem, number>;
}

/** Face-up and reserved cards with what they still cost, ranked by worth per estimated turn, best first. */
function rankTargets(s: S, p: PlayerId, bonuses: Record<Gem, number>, worth: Record<Gem, number>) {
  const held = tokensOf(s, p);
  const out: { card: string; due: GemCost; score: number }[] = [];
  for (const card of [...LEVELS.flatMap((l) => marketCards(s, l)), ...inZone(s, ids.reserve(p))]) {
    if (card === null) continue;
    const props = cardProps(s, card);
    const due = owed(props.cost, bonuses);
    if (GEMS.reduce((n, g) => n + (due[g] ?? 0), 0) > TOKEN_LIMIT) continue;
    // Gems the supply cannot provide must come as gold, one reserve (a turn) each.
    const scarce = GEMS.reduce((n, g) => n + Math.max(0, (due[g] ?? 0) - held[g] - s.g.supply[g]), 0);
    const turns = Math.ceil(missing(due, held) / 2.5) + scarce + 1;
    out.push({ card, due, score: (props.points + worth[props.bonus]) / turns });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** The tokens held after a take or reserve move, discards returned. */
function tokensAfter(s: S, held: TokenCounts, m: MoveRequest): TokenCounts {
  const pl = m.payload as TakeGemsPayload | ReservePayload;
  const gained: Token[] = 'gems' in pl ? pl.gems : s.g.supply[GOLD] > 0 ? [GOLD] : [];
  const after = plus(held, gained);
  for (const t of pl.discard ?? []) after[t]--;
  return after;
}

/** One of the highest-scoring moves, picked by the bot's own rng. */
function best(moves: MoveRequest[], score: (m: MoveRequest) => number, rng: Rng): MoveRequest | undefined {
  let top = -Infinity;
  let pool: MoveRequest[] = [];
  for (const m of moves) {
    const v = score(m);
    if (v > top + 1e-9) [top, pool] = [v, [m]];
    else if (v > top - 1e-9) pool.push(m);
  }
  return pool.length > 0 ? rng.pick(pool) : undefined;
}

/**
 * Easy bot: buys the best card it can afford; otherwise collects gems toward the card that is
 * cheapest to finish for its worth (now and then a runner-up instead), returning the tokens it
 * needs least; reserves when gems cannot help, for the gold; passes only when it must.
 * `rng` is the bot's own stream, never `s.ctx.rng`.
 */
export function chooseBotMove(s: GameState<GemGuildG>, player: PlayerId, rng: Rng): MoveRequest {
  const legal = enumerateLegal(gemGuild, s, player);
  if (legal.length === 0) throw new EngineError('No legal moves for bot');
  const held = tokensOf(s, player);
  const bonuses = bonusesOf(s, player);
  const worth = bonusValues(s, player, bonuses);

  const buy = best(
    legal.filter((m) => m.move === 'buy'),
    (m) => {
      const card = (m.payload as BuyPayload).card;
      const props = cardProps(s, card);
      return props.points * 3 + worth[props.bonus] - (paymentFor(s, player, card)[GOLD] ?? 0) * 0.3;
    },
    rng,
  );
  if (buy) return buy;

  const ranked = rankTargets(s, player, bonuses, worth);
  // Now and then chase the second or third best card instead.
  if (ranked.length > 1 && rng.int(0, 9) === 0) {
    const [alt] = ranked.splice(rng.int(1, Math.min(2, ranked.length - 1)), 1);
    ranked.unshift(alt!);
  }
  const plan = ranked.slice(0, 3);
  const weights = [10, 3, 1];
  const planScore = (m: MoveRequest) => {
    const after = tokensAfter(s, held, m);
    return -plan.reduce((n, t, i) => n + weights[i]! * missing(t.due, after), 0);
  };

  const take = best(
    legal.filter((m) => m.move === 'takeGems'),
    planScore,
    rng,
  );
  const target = plan[0];
  if (take && (!target || missing(target.due, tokensAfter(s, held, take)) < missing(target.due, held))) return take;

  // Gems do not help: reserve the best planned face-up card for a gold.
  if (s.g.supply[GOLD] > 0) {
    const reserves = legal.filter((m) => m.move === 'reserve');
    const goal = plan.find((t) => reserves.some((m) => (m.payload as ReservePayload).card === t.card));
    const reserve = goal && best(reserves.filter((m) => (m.payload as ReservePayload).card === goal.card), planScore, rng);
    if (reserve) return reserve;
  }
  return take ?? rng.pick(legal);
}
