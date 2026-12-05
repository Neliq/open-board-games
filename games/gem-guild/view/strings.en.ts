import type { Token } from '../src';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** User-facing Gem Guild strings (English). */
export const strings = {
  tableLabel: 'Gem Guild table',
  tokens: {
    white: 'Diamond',
    blue: 'Sapphire',
    green: 'Emerald',
    red: 'Ruby',
    black: 'Onyx',
    gold: 'Gold',
  } satisfies Record<Token, string>,

  // The action strip under the table.
  hintIdle: 'Pick gems from the supply, or click a card to buy or reserve it.',
  hintStuck: 'No action is possible this turn.',
  pass: 'Pass',
  pickedLabel: 'Picked gems',
  hintGems: 'Pick three different gems, or two alike from a pile of four or more.',
  hintGemsLeft: (n: number) => `Only ${plural(n, 'kind of gem is', 'kinds of gem are')} left: take one of each.`,
  hintTake: 'Take these gems?',
  take: 'Take',
  cancel: 'Cancel',
  confirm: 'Confirm',
  buy: 'Buy',
  reserve: 'Reserve',
  reserveGold: 'Reserve + gold',
  cardHint: (gem: string, points: number) => (points > 0 ? `${gem} card, ${plural(points, 'prestige point', 'prestige points')}.` : `${gem} card.`),
  costLabel: 'Cost',
  payLabel: 'You pay',
  counts: (label: string, list: string) => `${label}: ${list}`,
  deckHint: (level: number) => `Reserve the top card of the level ${level} deck, unseen?`,
  cantAfford: 'You cannot afford it yet.',
  discardTitle: 'Return tokens',
  discardHint: (need: number) => `You may keep ten tokens: choose ${plural(need, 'token', 'tokens')} to put back.`,
  putBack: (token: string, left: number) => `Put back a ${token} (${left} left)`,
  keep: (token: string) => `Keep the ${token}`,
  returningLabel: 'Going back',
  nobleTitle: 'Choose a noble',
  nobleHint: 'Several nobles would visit you. Choose the one who comes.',
  nobleOption: (needs: string, points: number) => `Noble asking for ${needs}: ${plural(points, 'prestige point', 'prestige points')}`,
  need: (n: number, gem: string) => `${n} ${gem}`,

  // The HUD.
  playersLabel: 'Players',
  bot: 'Bot',
  winner: 'Winner',
  prestige: (n: number) => plural(n, 'prestige point', 'prestige points'),
  prestigeIcon: '★',
  nobleIcon: '♛',
  bonusesLabel: 'Bonuses',
  bonus: (gem: string, n: number) => `${gem} bonus ${n}`,
  tokensLabel: 'Tokens',
  token: (token: string, n: number) => `${token} ${n}`,
  tokenTotal: (n: number, limit: number) => `${n} of ${limit} tokens`,
  reserved: (n: number) => `${n} reserved`,
  nobles: (n: number) => plural(n, 'noble', 'nobles'),
  lastRound: 'Last round: the game ends once this round is over.',
  revealLabel: 'Final standings',
  cards: (n: number) => plural(n, 'card', 'cards'),
  reason: {
    points: 'Most prestige wins.',
    'fewest-cards': 'Tied on prestige: the fewest cards bought wins.',
    shared: 'Tied on prestige and cards: the win is shared.',
  } as Record<string, string>,
};
