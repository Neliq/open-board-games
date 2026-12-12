import type { CardColor } from '../src';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** User-facing Iron Meridian strings (English). */
export const strings = {
  tableLabel: 'Iron Meridian map',
  colors: {
    purple: 'purple',
    blue: 'blue',
    orange: 'orange',
    yellow: 'yellow',
    white: 'white',
    green: 'green',
    black: 'black',
    red: 'red',
    wild: 'engine',
  } satisfies Record<CardColor, string>,
  cards: (n: number, color: CardColor) => (color === 'wild' ? plural(n, 'engine', 'engines') : `${n} ${color}`),

  // The action panel.
  panelLabel: 'Your turn',
  handLabel: 'Your cards',
  marketLabel: 'Face-up cards',
  deck: 'Deck',
  deckLabel: (n: number) => `Draw blind from the deck (${plural(n, 'card', 'cards')} left)`,
  faceUp: (color: string) => `Take the face-up ${color} card`,
  drawTickets: 'Draw tickets',
  ticketsLabel: 'Your tickets',
  ticket: (a: string, b: string, points: number, done: boolean) => `${a} – ${b}, ${points}${done ? ', joined' : ''}`,
  hintMain: 'Draw cards, pick a route or city on the map, or draw tickets.',
  hintSecond: 'Take a second card (not a face-up engine).',
  hintPick: (min: number) => `Choose the tickets to keep (at least ${min}).`,
  keep: (n: number) => `Keep ${plural(n, 'ticket', 'tickets')}`,
  routeTitle: (a: string, b: string, len: number, color: string) => `${a} – ${b}: ${plural(len, 'train', 'trains')}, ${color}`,
  tunnelNote: 'Tunnel: up to 3 more cards may be asked for.',
  ferryNote: (n: number) => `Ferry: needs ${plural(n, 'engine', 'engines')}.`,
  pay: (color: CardColor | null, n: number, wilds: number) =>
    [color && n > 0 ? `${n} ${color}` : null, wilds > 0 ? plural(wilds, 'engine', 'engines') : null].filter(Boolean).join(' + '),
  cannotPay: 'You do not have the cards for this.',
  stationTitle: (city: string, cost: number) => `Station in ${city}: ${plural(cost, 'card', 'cards')} of one colour`,
  tunnelTitle: (extra: number, color: string | null) => `The tunnel asks for ${extra} more ${color ?? 'engine'}${extra === 1 ? '' : 's'}.`,
  giveUp: 'Give up',
  cancel: 'Cancel',
  pass: 'Pass',
  reason: (r: string) => `${cap(r)}.`,

  // The HUD.
  playersLabel: 'Players',
  bot: 'Bot',
  winner: 'Winner',
  lastRound: 'Last round!',
  points: (n: number) => plural(n, 'point', 'points'),
  trains: (n: number) => plural(n, 'train', 'trains'),
  cardCount: (n: number) => plural(n, 'card', 'cards'),
  ticketCount: (n: number) => plural(n, 'ticket', 'tickets'),
  stations: (n: number) => plural(n, 'station', 'stations'),
  livery: (name: string) => `${name} trains`,
  revealLabel: 'Final scores',
  revealHead: ['Player', 'Routes', 'Tickets', 'Stations', 'Longest', 'Total'],
  longest: (n: number, bonus: number) => `${n}${bonus > 0 ? ` (+${bonus})` : ''}`,
  winReason: {
    points: 'Most points wins.',
    tickets: 'Tied on points: most tickets completed wins.',
    stations: 'Tied on points and tickets: fewest stations built wins.',
    longest: 'Tied: the longest line wins.',
    shared: 'Tied all the way: the win is shared.',
  } as Record<string, string>,
};
