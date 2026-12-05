import type { CornerId, EdgeId, HexKey } from '@obg/components/boards/hex';
import { covers, payWithWild, subtract, total, type Bag } from '@obg/components/resources';
import { EngineError, type GameState, type MoveRequest, type PlayerId, type Rng } from '@obg/engine';
import { CARDS, cardKey, hasCharter, type CardKey } from './cards';
import { BANK_RATE, BASE, COSTS, GUILD_RATE, MARKET_SIZE, RESOURCES, YIELD, ids, type Base, type Resource } from './constants';
import { BOARD } from './map';
import { connectedCorners, enumerateBuild, type BuildPayload } from './moves/build';
import { enumerateBuyCard, enumeratePlayEvent, enumerateLevyGive, type PlayEventPayload } from './moves/cards';
import { enumerateNudge, enumerateStorm, isStormLegal } from './moves/roll';
import { enumeratePlace } from './moves/setup';
import { enumerateBankTrade, enumerateAnswer, isOfferLegal, type OfferPayload } from './moves/trade';
import { handOf, holdLimit, piecesLeft, pointsOf, production, tileAt } from './queries';
import type { CloudwrightsG } from './state';

type S = GameState<CloudwrightsG>;

// The easy bot reads only public state: tiles through `tileAt` (null while face down), hands,
// pieces and market slots. It never looks inside `frontier:*` zones or the deck, so it plays the
// same from a player view as from the full state. `rng` is the bot's own stream.

/** What one unit of each resource is worth to the bot (gold is wild, crystal is scarce). */
const WORTH: Record<Resource, number> = { timber: 1, grain: 1, stone: 1.1, crystal: 1.2, gold: 1.4 };
const ON_MAP = new Set(BOARD.tiles);
/** Cards by how much the bot wants them: monuments first, then charters, events last. */
const CARD_RANK = { monument: 2, charter: 3, event: 5 } as const;

const isFaceDown = (s: S, k: HexKey): boolean => ON_MAP.has(k) && tileAt(s, k) === null;

/** Expected yield of a corner: each face-up tile's worth (every face shows up equally often), plus variety. */
function cornerValue(s: S, c: CornerId): number {
  let v = 0;
  const kinds = new Set<Resource>();
  for (const k of BOARD.corners[c]!.hexes) {
    const tile = tileAt(s, k);
    if (tile) {
      const r = YIELD[tile.kind];
      kinds.add(r);
      v += WORTH[r] * (s.g.storm === k ? 0.3 : 1);
    } else if (ON_MAP.has(k)) v += 0.4;
  }
  return v + 0.3 * kinds.size;
}

/** A free corner a camp may stand on once reached (no neighbour, a face-up tile). */
function campSpot(s: S, c: CornerId): boolean {
  const corner = BOARD.corners[c]!;
  return !s.g.buildings[c] && !corner.adjacent.some((a) => s.g.buildings[a]) && corner.hexes.some((k) => tileAt(s, k));
}

/** Resources still missing to pay `cost` from `hand`, gold standing in for any. */
function missing(cost: Bag<Resource>, hand: Bag<Resource>): number {
  let short = 0;
  for (const r of RESOURCES) if (r !== 'gold') short += Math.max(0, (cost[r] ?? 0) - (hand[r] ?? 0));
  return Math.max(0, short + (cost.gold ?? 0) - (hand.gold ?? 0));
}

const minus = (hand: Bag<Resource>, b: Bag<Resource>): Bag<Resource> => {
  const out = { ...hand };
  subtract(out, b);
  return out;
};

/** One of the highest-scoring items, ties broken by the bot's rng (or the first, without one). */
function best<T>(items: T[], score: (x: T) => number, rng?: Rng): T | undefined {
  let top = -Infinity;
  let pool: T[] = [];
  for (const x of items) {
    const v = score(x);
    if (v > top + 1e-9) [top, pool] = [v, [x]];
    else if (v > top - 1e-9) pool.push(x);
  }
  return pool.length === 0 ? undefined : rng ? rng.pick(pool) : pool[0];
}

/**
 * How promising a bridge is: tiles it flips, plus the best camp spot it brings closer (halved per
 * further step over open edges, at most three).
 */
function bridgeValue(s: S, p: PlayerId, e: EdgeId, mine: Set<CornerId>): number {
  const v = 2 * BOARD.edges[e]!.hexes.filter((k) => isFaceDown(s, k)).length;
  if (piecesLeft(s, p).camp === 0) return v;
  let reach = 0;
  for (const start of BOARD.edges[e]!.corners) {
    if (mine.has(start)) continue;
    const seen = new Set<CornerId>([start]);
    let frontier = [start];
    for (let d = 0; d <= 3 && frontier.length > 0; d++) {
      const next: CornerId[] = [];
      for (const c of frontier) {
        if (campSpot(s, c)) reach = Math.max(reach, cornerValue(s, c) * 0.5 ** d);
        // A rival's building blocks the way on.
        if (s.g.buildings[c] && s.g.buildings[c]!.owner !== p) continue;
        for (const ce of BOARD.corners[c]!.edges) {
          if (s.g.bridges[ce]) continue;
          for (const n of BOARD.edges[ce]!.corners) {
            if (!seen.has(n)) {
              seen.add(n);
              next.push(n);
            }
          }
        }
      }
      frontier = next;
    }
  }
  return v + reach;
}

interface Goal {
  cost: Bag<Resource>;
  rank: number;
}

/** What the bot is saving for: the cheapest to finish of what it could use, by priority. */
function goalOf(s: S, p: PlayerId): Goal | undefined {
  const hand = handOf(s, p);
  const left = piecesLeft(s, p);
  const goals: Goal[] = [];
  const ownCamp = Object.values(s.g.buildings).some((b) => b.owner === p && b.kind === 'camp');
  if (left.village > 0 && ownCamp) goals.push({ cost: COSTS.village, rank: 0 });
  if (left.camp > 0) {
    const reached = [...connectedCorners(s, p)].some(
      (c) => campSpot(s, c) && BOARD.corners[c]!.edges.some((e) => s.g.bridges[e] === p),
    );
    goals.push(reached ? { cost: COSTS.camp, rank: 1 } : { cost: COSTS.bridge, rank: 4 });
  }
  for (const key of wantedCards(s, p)) goals.push({ cost: CARDS[key].cost, rank: CARD_RANK[CARDS[key].kind] });
  return best(goals, (g) => -(missing(g.cost, hand) + 0.6 * g.rank));
}

/** Market cards `p` may still buy (not a charter it holds). */
function wantedCards(s: S, p: PlayerId): CardKey[] {
  const out: CardKey[] = [];
  for (let i = 0; i < MARKET_SIZE; i++) {
    for (const card of s.table.zones[ids.slot(i)]?.entities ?? []) {
      const key = cardKey(s, card);
      if (key && !hasCharter(s, p, key)) out.push(key);
    }
  }
  return out;
}

/** Whether spending `cost` keeps the goal as close as it was (or the hand is near the limit anyway). */
function spareFor(s: S, p: PlayerId, goal: Goal | undefined, cost: Bag<Resource>): boolean {
  const hand = handOf(s, p);
  const pay = payWithWild(hand, cost, 'gold');
  if (!pay) return false;
  if (!goal || total(hand) >= holdLimit(s, p) - 1) return true;
  return missing(goal.cost, minus(hand, pay)) <= missing(goal.cost, hand);
}

/** A resource's keep value: its worth, more while the goal still needs it. */
function keepValue(r: Resource, hand: Bag<Resource>, goal: Goal | undefined): number {
  const need = goal?.cost[r] ?? 0;
  return WORTH[r] + ((hand[r] ?? 0) <= need ? 3 : 0) - 0.2 * Math.max(0, (hand[r] ?? 0) - need);
}

/** The least wanted resource in `hand`. */
function cheapest(hand: Bag<Resource>, goal: Goal | undefined): Resource | undefined {
  const held = RESOURCES.filter((r) => (hand[r] ?? 0) > 0);
  return best(held, (r) => -keepValue(r, hand, goal));
}

function chooseSetup(s: S, p: PlayerId, rng: Rng): MoveRequest {
  const place = best(
    enumeratePlace(s, p),
    (pl) => cornerValue(s, pl.corner) + 0.1 * bridgeValue(s, p, pl.edge, new Set([pl.corner])),
    rng,
  );
  if (!place) throw new EngineError('No opening placement for bot');
  return { move: 'place', payload: place };
}

/** Nudges a die when that pays clearly more than the gold it costs; otherwise produces. */
function chooseNudge(s: S, p: PlayerId, rng: Rng): MoveRequest {
  const gainWorth = (dice: [number, number]) => {
    const bag = production({ ...s, g: { ...s.g, dice } })[p] ?? {};
    return RESOURCES.reduce((n, r) => n + WORTH[r] * (bag[r] ?? 0), 0);
  };
  const now = gainWorth(s.g.dice!);
  const free = hasCharter(s, p, 'crystalLens') && !s.g.turn.lensUsed;
  const nudge = best(
    enumerateNudge(s, p),
    (pl) => {
      const dice: [number, number] = [...s.g.dice!];
      dice[pl.die] += pl.delta;
      return gainWorth(dice);
    },
    rng,
  );
  if (nudge) {
    const dice: [number, number] = [...s.g.dice!];
    dice[nudge.die] += nudge.delta;
    if (gainWorth(dice) - now > (free ? 0.5 : WORTH.gold + 0.3)) return { move: 'nudge', payload: nudge };
  }
  return { move: 'produce', payload: {} };
}

/** How much putting the storm on `hex` hurts rivals more than the bot (leaders count extra). */
function stormScore(s: S, p: PlayerId, hex: HexKey | null): number {
  if (hex === null) return 0;
  let v = 0;
  const lead = Math.max(...s.ctx.players.map((q) => pointsOf(s, q)));
  for (const [c, b] of Object.entries(s.g.buildings)) {
    if (!BOARD.corners[c]!.hexes.includes(hex)) continue;
    const size = b.kind === 'village' ? 2 : 1;
    v += b.owner === p ? -2 * size : size * (pointsOf(s, b.owner) === lead ? 1.5 : 1);
  }
  return v;
}

function chooseStorm(s: S, p: PlayerId, rng: Rng): MoveRequest {
  const pl = best(
    enumerateStorm(s).filter((x) => isStormLegal(s, p, x) === true),
    (x) => stormScore(s, p, x.hex),
    rng,
  );
  return { move: 'moveStorm', payload: pl! };
}

function chooseAnswer(s: S, p: PlayerId): MoveRequest {
  const offer = s.g.offer!;
  const canAccept = enumerateAnswer(s, p).some((pl) => pl.accept);
  if (!canAccept) return { move: 'answer', payload: { accept: false } };
  const hand = handOf(s, p);
  const after = minus(hand, offer.want);
  for (const [r, n] of Object.entries(offer.give) as [Resource, number][]) after[r] = (after[r] ?? 0) + n;
  // What the bot could use, by cost: its goal, and any build or card it could place or buy.
  const goal = goalOf(s, p);
  const wants: Bag<Resource>[] = wantedCards(s, p).map((key) => CARDS[key].cost);
  if (goal) wants.push(goal.cost);
  const affordsNew = wants.some((cost) => payWithWild(after, cost, 'gold') && !payWithWild(hand, cost, 'gold'));
  const givesLast = (Object.entries(offer.want) as [Resource, number][]).some(
    ([r, n]) => (goal?.cost[r] ?? 0) > 0 && (hand[r] ?? 0) - n <= 0,
  );
  return { move: 'answer', payload: { accept: affordsNew && !givesLast } };
}

function chooseLevy(s: S, p: PlayerId): MoveRequest {
  const hand = handOf(s, p);
  const legal = new Set(enumerateLevyGive(s, p).map((pl) => pl.resource));
  const resource = cheapest(Object.fromEntries(Object.entries(hand).filter(([r]) => legal.has(r as Resource))), goalOf(s, p));
  return { move: 'levyGive', payload: { resource: resource! } };
}

/** Unbridged edges at the bot's corners that are worth a bridge. */
function usefulBridgeEdges(s: S, p: PlayerId, mine: Set<CornerId>): EdgeId[] {
  if (piecesLeft(s, p).bridge === 0) return [];
  return Object.keys(BOARD.edges).filter(
    (e) => !s.g.bridges[e] && BOARD.edges[e]!.corners.some((c) => mine.has(c)) && bridgeValue(s, p, e, mine) > 0.5,
  );
}

/** The event worth playing now, with its target; undefined when none pays. */
function chooseEvent(s: S, p: PlayerId, goal: Goal | undefined, rng: Rng): PlayEventPayload | undefined {
  const plays = enumeratePlayEvent(s, p);
  if (plays.length === 0) return undefined;
  const hand = handOf(s, p);
  const score = (pl: PlayEventPayload): number => {
    switch (cardKey(s, pl.card) as CardKey) {
      case 'windfall': {
        const after = { ...hand };
        for (const [r, n] of Object.entries(pl.take ?? {})) after[r as Base] = (after[r as Base] ?? 0) + n;
        return 1 + (goal ? missing(goal.cost, hand) - missing(goal.cost, after) : 0);
      }
      case 'gale':
        return stormScore(s, p, pl.hex ?? null) - stormScore(s, p, s.g.storm) - 0.5;
      case 'tailwind':
        return s.g.turn.freeBridges === 0 && usefulBridgeEdges(s, p, connectedCorners(s, p)).length > 0 ? 1 : -1;
      default:
        return 1;
    }
  };
  const play = best(plays, score, rng);
  return play && score(play) > 0 ? play : undefined;
}

function chooseAct(s: S, p: PlayerId, rng: Rng): MoveRequest {
  const offer = s.g.offer;
  if (offer) {
    const partner = offer.accepted.length > 0 ? rng.pick(offer.accepted) : null;
    return { move: 'pickPartner', payload: { partner } };
  }
  const hand = handOf(s, p);
  const goal = goalOf(s, p);

  const event = chooseEvent(s, p, goal, rng);
  if (event) return { move: 'playEvent', payload: event };

  const builds = enumerateBuild(s, p);
  const pick = (kind: BuildPayload['kind'], score: (b: BuildPayload) => number) =>
    best(
      builds.filter((b) => b.kind === kind),
      score,
      rng,
    );
  const village = pick('village', (b) => cornerValue(s, b.at));
  if (village) return { move: 'build', payload: village };
  const camp = pick('camp', (b) => cornerValue(s, b.at));
  if (camp) return { move: 'build', payload: camp };

  const buys = enumerateBuyCard(s, p);
  const buyOf = (kind: 'monument' | 'charter' | 'event') =>
    best(
      buys.filter((b) => CARDS[cardKey(s, b.card)!].kind === kind),
      (b) => (CARDS[cardKey(s, b.card)!].points ?? 0) - total(CARDS[cardKey(s, b.card)!].cost) * 0.1,
      rng,
    );
  const monument = buyOf('monument');
  if (monument) return { move: 'buyCard', payload: monument };
  const charter = buyOf('charter');
  if (charter && spareFor(s, p, goal, CARDS[cardKey(s, charter.card)!].cost)) return { move: 'buyCard', payload: charter };

  const mine = connectedCorners(s, p);
  const bridge = pick('bridge', (b) => bridgeValue(s, p, b.at, mine));
  if (bridge && bridgeValue(s, p, bridge.at, mine) > 0.5) {
    const free = s.g.turn.freeBridges > 0;
    if (free || goal?.rank === 4 || spareFor(s, p, goal, COSTS.bridge)) return { move: 'build', payload: bridge };
  }

  // Trading post: surplus beyond the goal for a resource the goal still lacks.
  if (goal && missing(goal.cost, hand) > 0) {
    const lacking = RESOURCES.filter((r) => (hand[r] ?? 0) < (goal.cost[r] ?? 0));
    const trade = best(
      enumerateBankTrade(s, p).filter((t) => lacking.includes(t.get)),
      (t) => (hand[t.give] ?? 0) - (goal.cost[t.give] ?? 0) - WORTH[t.give],
      rng,
    );
    if (trade && covers(hand, { [trade.give]: (goal.cost[trade.give] ?? 0) + (hasCharter(s, p, 'tradeGuild') ? GUILD_RATE : BANK_RATE) })) {
      return { move: 'bankTrade', payload: trade };
    }
    // One 1-for-1 offer a turn for a missing resource, paid from surplus.
    if (s.g.turn.offers === 0) {
      const want = lacking.find((r) => r !== 'gold');
      const spare = BASE.filter((r) => r !== want && (hand[r] ?? 0) > (goal.cost[r] ?? 0));
      const give = best(spare, (r) => (hand[r] ?? 0) - (goal.cost[r] ?? 0) - WORTH[r], rng);
      const pl: OfferPayload | undefined = want && give ? { give: { [give]: 1 }, want: { [want]: 1 }, to: 'all' } : undefined;
      if (pl && isOfferLegal(s, p, pl) === true) return { move: 'offer', payload: pl };
    }
  }

  // An event card when the hand would spill over anyway, or when nothing else is left to save for.
  const eventBuy = buyOf('event');
  if (eventBuy && (!goal || total(hand) >= holdLimit(s, p) - 1)) return { move: 'buyCard', payload: eventBuy };

  return endTurn(s, p, goal);
}

/** Ends the turn, returning the least wanted resources over the hold limit. */
function endTurn(s: S, p: PlayerId, goal: Goal | undefined): MoveRequest {
  const hand = { ...handOf(s, p) };
  const excess = total(hand) - holdLimit(s, p);
  if (excess <= 0) return { move: 'endTurn', payload: {} };
  const discard: Bag<Resource> = {};
  for (let i = 0; i < excess; i++) {
    const r = cheapest(hand, goal)!;
    subtract(hand, { [r]: 1 });
    discard[r] = (discard[r] ?? 0) + 1;
  }
  return { move: 'endTurn', payload: { discard } };
}

/**
 * Easy bot (spec §5.4): opens on the corners with the richest, most varied tiles; nudges when it
 * clearly pays; storms the rivals' best tile; then builds village > camp > monument > charter >
 * bridge toward a camp spot or the frontier, bank-trades and posts one 1-for-1 offer a turn toward
 * its goal, and ends the turn discarding what it wants least. It accepts offers that let it afford
 * something new without giving up its last unit of a goal resource.
 */
export function chooseBotMove(s: GameState<CloudwrightsG>, player: PlayerId, rng: Rng): MoveRequest {
  if (s.ctx.gameover) throw new EngineError('No legal moves for bot');
  if (s.ctx.awaiting) {
    if (s.ctx.awaiting.players[0] !== player) throw new EngineError('No legal moves for bot');
    return s.ctx.awaiting.moves.includes('levyGive') ? chooseLevy(s, player) : chooseAnswer(s, player);
  }
  if (player !== s.ctx.currentPlayer) throw new EngineError('No legal moves for bot');
  switch (s.ctx.phase) {
    case 'setup':
      return chooseSetup(s, player, rng);
    case 'roll':
      return { move: 'roll', payload: {} };
    case 'nudge':
      return chooseNudge(s, player, rng);
    case 'storm':
      return chooseStorm(s, player, rng);
    default:
      return chooseAct(s, player, rng);
  }
}
