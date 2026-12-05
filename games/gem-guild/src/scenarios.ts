import { EngineError, moveEntities } from '@obg/engine';
import type { GameState, PlayerId, Scenario } from '@obg/engine';
import { LEVELS, ids, type Gem, type Token } from './constants';
import { cardProps, inZone, marketCards } from './queries';
import { startingSupply } from './setup';
import type { GemGuildG, TokenCounts } from './state';

export const SCENARIO_PLAYERS = ['p0', 'p1'] as const;

export interface Arrangement {
  /** Bought cards per player, pulled from wherever they lie. */
  tableau?: Partial<Record<PlayerId, string[]>>;
  /** Reserved cards per player, pulled from wherever they lie. */
  reserve?: Partial<Record<PlayerId, string[]>>;
  /** Face-up cards by slot id (`market:<level>:<i>`); a card already there goes under its deck. */
  market?: Record<string, string>;
  /** The face-up nobles; the others leave the game. */
  nobles?: string[];
  /** Nobles that already visited each player. */
  visited?: Partial<Record<PlayerId, string[]>>;
  /** Tokens each player holds (unlisted players hold none); they come out of the starting supply. */
  tokens?: Partial<Record<PlayerId, Partial<TokenCounts>>>;
  /** Supply piles set after `tokens` (e.g. a short pile). */
  supply?: Partial<TokenCounts>;
  /** Whose turn it is; the turn order continues from here. */
  current?: PlayerId;
  lastRound?: boolean;
}

/** Rearranges a freshly set-up Gem Guild state (call from a Scenario `setup`). */
export function arrange(draft: GameState<GemGuildG>, a: Arrangement): void {
  const t = draft.table;
  for (const [p, cards] of Object.entries(a.tableau ?? {})) moveEntities(t, cards ?? [], ids.tableau(p));
  for (const [p, cards] of Object.entries(a.reserve ?? {})) moveEntities(t, cards ?? [], ids.reserve(p));
  for (const [slot, card] of Object.entries(a.market ?? {})) {
    const level = cardProps(draft, card).level;
    for (const old of [...inZone(draft, slot)]) {
      if (old !== card) moveEntities(t, [old], ids.deck(level), 'bottom');
    }
    moveEntities(t, [card], slot);
  }
  // Slots emptied above are dealt again from their decks.
  for (const level of LEVELS) {
    marketCards(draft, level).forEach((card, i) => {
      const top = inZone(draft, ids.deck(level)).at(-1);
      if (card === null && top !== undefined) moveEntities(t, [top], ids.slot(level, i));
    });
  }

  if (a.nobles) {
    moveEntities(t, [...inZone(draft, ids.NOBLES)], ids.NOBLES_UNUSED);
    moveEntities(t, a.nobles, ids.NOBLES);
  }
  for (const [p, nobles] of Object.entries(a.visited ?? {})) moveEntities(t, nobles ?? [], ids.noblesOf(p));

  if (a.tokens) {
    const supply = startingSupply(draft.ctx.players.length);
    for (const p of draft.ctx.players) {
      const held = { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0, ...a.tokens[p] };
      for (const k of Object.keys(held) as Token[]) supply[k] -= held[k];
      draft.g.tokens[p] = held;
    }
    draft.g.supply = supply;
  }
  Object.assign(draft.g.supply, a.supply);

  if (a.current !== undefined) {
    if (!draft.ctx.players.includes(a.current)) throw new EngineError(`Unknown player: ${a.current}`);
    draft.ctx.currentPlayer = a.current;
  }
  if (a.lastRound !== undefined) draft.g.lastRound = a.lastRound;
}

export type GemGuildScenarioId =
  | 'setup'
  | 'take-three'
  | 'take-two'
  | 'reserve'
  | 'buy'
  | 'token-limit'
  | 'noble'
  | 'last-round';

const players = [...SCENARIO_PLAYERS];

const sc = (
  id: GemGuildScenarioId,
  a: Arrangement,
  script: Scenario<GemGuildG>['script'] = [],
): Scenario<GemGuildG> => ({
  id,
  players,
  setup: (draft) => arrange(draft, { current: 'p0', ...a }),
  script,
});

const take = (player: PlayerId, gems: Gem[], discard?: Token[]) => ({
  player,
  move: 'takeGems',
  payload: discard ? { gems, discard } : { gems },
});
const reserve = (player: PlayerId, card: string) => ({ player, move: 'reserve', payload: { card } });
const buy = (player: PlayerId, card: string) => ({ player, move: 'buy', payload: { card } });

// Card ids: `card:<level>:<5 × template + colour>`, colours white 0, blue 1, green 2, red 3, black 4
// (see cards.ts). Nobles 0-4 want 4 + 4, nobles 5-9 want 3 + 3 + 3.
export const gemGuildScenarios: Record<GemGuildScenarioId, Scenario<GemGuildG>> = {
  // Fresh two-player table: 4 gems a colour, 5 gold, 4 cards a level face up, 3 nobles.
  setup: sc('setup', {}),
  // Three different colours.
  'take-three': sc('take-three', {}, [take('p0', ['white', 'blue', 'green'])]),
  // Two of one colour: the red pile holds 4, the blue pile only 3.
  'take-two': sc('take-two', { tokens: { p1: { blue: 1 } } }, [take('p0', ['red', 'red'])]),
  // p0 reserves a face-up card (3 prestige, 6 green) and takes a gold; its slot is dealt again.
  // p1 then reserves the top card of the level 3 deck unseen.
  reserve: sc('reserve', { market: { 'market:2:1': 'card:2:25' } }, [
    reserve('p0', 'card:2:25'),
    reserve('p1', 'deck:3'),
  ]),
  // The white card costs 3 blue, 2 green, 2 black. Bonuses (2 blue, 1 green) leave 1 blue, 1 green
  // and 2 black to pay: p0 pays a blue, a green, a black and a gold for the missing black.
  buy: sc(
    'buy',
    {
      market: { 'market:2:0': 'card:2:0' },
      tableau: { p0: ['card:1:1', 'card:1:6', 'card:1:2'] },
      reserve: { p0: ['card:3:2'] },
      tokens: { p0: { blue: 1, green: 1, black: 1, red: 2, gold: 1 } },
    },
    [buy('p0', 'card:2:0')],
  ),
  // p0 holds 9 tokens, takes 3 and returns the 2 it needs least, ending with exactly 10.
  'token-limit': sc(
    'token-limit',
    { tokens: { p0: { white: 2, blue: 2, green: 2, red: 2, black: 1 } } },
    [take('p0', ['green', 'red', 'black'], ['white', 'white'])],
  ),
  // p0 has 4 white and 3 green bonuses; buying a green card meets noble 0 (4 white + 4 green).
  noble: sc(
    'noble',
    {
      nobles: ['noble:0', 'noble:6', 'noble:8'],
      market: { 'market:1:1': 'card:1:17' },
      tableau: { p0: ['card:1:0', 'card:1:5', 'card:1:10', 'card:1:15', 'card:1:2', 'card:1:7', 'card:1:12'] },
      tokens: { p0: { red: 1, blue: 2 } },
    },
    [buy('p0', 'card:1:17')],
  ),
  // p0 has 13 prestige and buys a 2-prestige card: the last round starts. p1, the last seat, still
  // plays, then the game ends and p0 wins on prestige (15 to 10).
  'last-round': sc(
    'last-round',
    {
      market: { 'market:2:2': 'card:2:17' },
      tableau: {
        p0: ['card:3:15', 'card:3:6', 'card:2:20', 'card:2:1', 'card:1:35'],
        p1: ['card:3:16', 'card:2:21', 'card:2:27'],
      },
      tokens: { p0: { black: 3, blue: 1 }, p1: { white: 1, red: 1 } },
    },
    [buy('p0', 'card:2:17'), take('p1', ['white', 'green', 'red'])],
  ),
};
