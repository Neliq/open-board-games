import type { GameEvent, GameState, PlayerId } from '@obg/engine';
import { GEMS, GOLD, LEVELS, TOKENS, ids, type CardProps, type Gem, type GemGuildG, type Level, type Token, type TokenCounts } from '../src';
import { cardOf, readTable } from './layout';

export type CardFrom =
  | { kind: 'market'; level: Level; slot: number }
  /** The top of a deck holding `count` cards. */
  | { kind: 'deck'; level: Level; count: number }
  | { kind: 'reserve'; index: number };

export type CardTo =
  | { kind: 'market'; level: Level; slot: number }
  | { kind: 'reserve'; index: number }
  | { kind: 'pile'; gem: Gem; index: number };

/** One chip in flight: from the `from`-th chip of its pile to the `to`-th of the other side's pile. */
export interface ChipMove {
  token: Token;
  from: number;
  to: number;
}

export type AnimPlan =
  /** Chips between the supply and the current player's piles. */
  | { kind: 'chips'; toPlayer: boolean; chips: ChipMove[]; duration: number }
  | {
      kind: 'card';
      /** The scene object that moves (a card id or a `hidden:` placeholder); null when a stand-in flies. */
      object: string | null;
      /** A placeholder hidden while the stand-in flies in its place (a hidden reserved card being bought). */
      hide: string | null;
      level: Level;
      /** The face a stand-in shows, when the viewer may see it. */
      face: { id: string; props: CardProps } | null;
      from: CardFrom;
      to: CardTo;
      /** Whether the card lies face up once it lands. */
      faceUp: boolean;
      /** Reserved cards sliding over to close the gap: object id and new index. */
      shift: { id: string; index: number }[];
      duration: number;
    }
  /** A noble leaves the row (`row` as it was) for the player's won nobles. */
  | { kind: 'noble'; noble: string; row: string[]; to: number; duration: number }
  | { kind: 'lastRound'; player: PlayerId; duration: number }
  /** The turn passes: the mover's area slides away (the next one slides in once committed). */
  | { kind: 'handover'; duration: number }
  | { kind: 'celebrate'; winners: PlayerId[]; duration: number };

export interface Durations {
  chips: number;
  card: number;
  deal: number;
  noble: number;
  lastRound: number;
  /** 0 skips the slide. */
  handover: number;
  celebrate: number;
}

/** Seconds per step; one step moves every chip of a take, return or payment together. */
export const DURATIONS: Durations = { chips: 0.5, card: 0.62, deal: 0.55, noble: 0.8, lastRound: 0.7, handover: 0.32, celebrate: 2.6 };

/** Under `prefers-reduced-motion`: shorter, never longer than the full timings, and no sliding areas. */
export function reducedDurations(): Durations {
  return { chips: 0.3, card: 0.4, deal: 0.35, noble: 0.45, lastRound: 0.4, handover: 0, celebrate: 1.4 };
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const isToken = (v: unknown): v is Token => (TOKENS as readonly unknown[]).includes(v);
const asLevel = (v: unknown): Level | null => ((LEVELS as readonly unknown[]).includes(v) ? (v as Level) : null);

/** Where everything is, tracked through one move's events. */
class Tracker {
  readonly supply: TokenCounts;
  readonly tokens: TokenCounts;
  readonly slots = new Map<string, { level: Level; slot: number }>();
  readonly decks: Record<Level, number>;
  /** Scene objects in the player's reserve, in order (card ids or placeholders). */
  readonly reserve: string[];
  readonly piles: Record<Gem, number>;
  readonly row: string[];
  won: number;

  constructor(before: GameState<GemGuildG>) {
    const c = readTable(before);
    this.supply = { ...c.supply };
    this.tokens = { ...c.tokens };
    for (const m of c.market) this.slots.set(m.id, { level: m.level, slot: m.slot });
    this.decks = { ...c.decks };
    this.reserve = c.reserve.map((r) => r.id);
    this.piles = Object.fromEntries(GEMS.map((g) => [g, c.piles[g].length])) as Record<Gem, number>;
    this.row = c.nobles.map((n) => n.id);
    this.won = c.won.length;
  }

  /** Moves `tokens` one by one, top chip first, and says where each leaves and lands. */
  chips(tokens: Token[], toPlayer: boolean): ChipMove[] {
    const [src, dst] = toPlayer ? [this.supply, this.tokens] : [this.tokens, this.supply];
    return tokens.map((t) => {
      const m = { token: t, from: src[t] - 1, to: dst[t] };
      src[t]--;
      dst[t]++;
      return m;
    });
  }
}

/**
 * Turns one move's events into animation steps, in order, from the pre-move view `before` (the
 * mover's area is the one on show). `after`, the committed view, supplies faces the events do not
 * carry: dealt cards, and whether a reserved card lands face up for this viewer. A celebration,
 * if any, always comes last. Unknown events are ignored.
 */
export function planAnimations(
  before: GameState<GemGuildG>,
  events: GameEvent[],
  d: Durations = DURATIONS,
  after?: GameState<GemGuildG>,
): AnimPlan[] {
  const tr = new Tracker(before);
  const out: AnimPlan[] = [];
  const tail: AnimPlan[] = [];
  const chips = (tokens: Token[], toPlayer: boolean) => {
    if (tokens.length > 0) out.push({ kind: 'chips', toPlayer, chips: tr.chips(tokens, toPlayer), duration: d.chips });
  };
  // A card's face as `before` shows it, else as `after` does (a dealt card, a hidden reserved one bought).
  const face = (id: string) => cardOf(before, id) ?? (after ? cardOf(after, id) : null);

  for (const e of events) {
    switch (e.type) {
      case 'GemsTaken':
        chips(strs(e.gems).filter(isToken), true);
        break;
      case 'TokensReturned':
        chips(strs(e.tokens).filter(isToken), false);
        break;
      case 'CardReserved': {
        const level = asLevel(e.level);
        if (level === null) break;
        const card = str(e.card);
        const at = card ? tr.slots.get(card) : undefined;
        const index = tr.reserve.length;
        // What this viewer finds in that reserve slot afterwards: the card, or a placeholder.
        const landed = after?.table.zones[ids.reserve(before.ctx.currentPlayer)]?.entities[index];
        const shown = landed ? face(landed) : null;
        let from: CardFrom;
        if (at) {
          from = { kind: 'market', ...at };
          tr.slots.delete(card);
        } else {
          from = { kind: 'deck', level, count: tr.decks[level] };
          tr.decks[level]--;
        }
        out.push({
          kind: 'card',
          object: at ? card : null,
          hide: null,
          level,
          face: at ? { id: card, props: face(card)! } : landed && shown ? { id: landed, props: shown } : null,
          from,
          to: { kind: 'reserve', index },
          faceUp: after ? shown !== null : at !== undefined,
          shift: [],
          duration: d.card,
        });
        tr.reserve.push(landed ?? card);
        if (e.gold === true) chips([GOLD], true);
        break;
      }
      case 'CardBought': {
        const card = str(e.card);
        const paid = new Map(e.paid && typeof e.paid === 'object' ? Object.entries(e.paid) : []);
        chips(
          TOKENS.flatMap((t) => {
            const n = paid.get(t);
            return typeof n === 'number' ? Array.from({ length: n }, () => t) : [];
          }),
          false,
        );
        const props = face(card);
        if (!props) break;
        const at = tr.slots.get(card);
        let from: CardFrom;
        let object: string | null = card;
        let hide: string | null = null;
        let shift: { id: string; index: number }[] = [];
        if (at) {
          from = { kind: 'market', ...at };
          tr.slots.delete(card);
        } else {
          // One of the player's reserved cards. Hidden from this viewer, any back will do: the last
          // one hides while a stand-in flies with the face the purchase reveals.
          let i = tr.reserve.indexOf(card);
          if (i < 0) {
            i = tr.reserve.length - 1;
            hide = tr.reserve[i] ?? null;
            object = null;
          }
          from = { kind: 'reserve', index: i };
          tr.reserve.splice(i, 1);
          shift = tr.reserve.slice(i).map((id, k) => ({ id, index: i + k }));
        }
        out.push({
          kind: 'card',
          object,
          hide,
          level: props.level,
          face: { id: card, props },
          from,
          to: { kind: 'pile', gem: props.bonus, index: tr.piles[props.bonus]++ },
          faceUp: true,
          shift,
          duration: d.card,
        });
        break;
      }
      case 'CardDealt': {
        const level = asLevel(e.level);
        const card = str(e.card);
        if (level === null || typeof e.slot !== 'number') break;
        const props = face(card);
        out.push({
          kind: 'card',
          object: null,
          hide: null,
          level,
          face: props ? { id: card, props } : null,
          from: { kind: 'deck', level, count: tr.decks[level] },
          to: { kind: 'market', level, slot: e.slot },
          faceUp: true,
          shift: [],
          duration: d.deal,
        });
        tr.decks[level]--;
        tr.slots.set(card, { level, slot: e.slot });
        break;
      }
      case 'NobleVisited': {
        const noble = str(e.noble);
        if (!tr.row.includes(noble)) break;
        out.push({ kind: 'noble', noble, row: [...tr.row], to: tr.won, duration: d.noble });
        tr.row.splice(tr.row.indexOf(noble), 1);
        tr.won++;
        break;
      }
      case 'LastRound':
        out.push({ kind: 'lastRound', player: str(e.player), duration: d.lastRound });
        break;
      case 'TurnEnded':
        if (d.handover > 0) out.push({ kind: 'handover', duration: d.handover });
        break;
      case 'GameWon':
        tail.push({ kind: 'celebrate', winners: strs(e.winners), duration: d.celebrate });
        break;
      default:
        break;
    }
  }
  return [...out, ...tail];
}
