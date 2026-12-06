import type { Bag } from '@obg/components/resources';
import { RESOURCES, type CardKey, type Resource } from '../src';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const RESOURCE_NAMES: Record<Resource, string> = { timber: 'timber', grain: 'grain', stone: 'stone', crystal: 'crystal', gold: 'gold' };

/** A bag in words: "2 timber and 1 crystal" (or "nothing"). */
function bagText(b: Bag<Resource>): string {
  const parts = RESOURCES.filter((r) => (b[r] ?? 0) > 0).map((r) => `${b[r]} ${RESOURCE_NAMES[r]}`);
  if (parts.length === 0) return 'nothing';
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** User-facing Cloudwrights strings (English). */
export const strings = {
  tableLabel: 'Cloudwrights sky archipelago',
  resources: { timber: 'Timber', grain: 'Grain', stone: 'Stone', crystal: 'Crystal', gold: 'Gold' } satisfies Record<Resource, string>,
  bag: bagText,
  costLabel: (cost: string) => `costs ${cost}`,
  free: 'free',

  // The action panel under the table.
  panelLabel: 'Actions',
  hintPlaceCamp: 'Place a camp: click a glowing corner of a core island.',
  hintPlaceBridge: 'Now its bridge: click a glowing edge beside the camp.',
  hintRoll: 'Roll the dice to start your turn.',
  roll: 'Roll',
  dieLabel: (i: number, value: number) => `Die ${i + 1} shows ${value}`,
  nudge: (i: number, up: boolean, cost: string) => `Nudge die ${i + 1} ${up ? 'up' : 'down'} (${cost})`,
  nudgeCost: (free: boolean) => (free ? 'free with your Crystal Lens' : '1 gold'),
  hintNudge: 'Pay 1 gold to turn a die up or down by one, as often as you like. Then collect.',
  produce: 'Collect',
  hintStorm: 'A double! Move the storm: click a face-up island, or send it off the map.',
  offMap: 'Off the map',
  pieces: { bridge: 'Bridge', camp: 'Camp', village: 'Village' },
  build: (piece: string, cost: string) => `Build a ${piece.toLowerCase()} (${cost})`,
  hintBuild: {
    bridge: 'Click a glowing edge to lay a bridge.',
    camp: 'Click a glowing corner to pitch a camp.',
    village: 'Click one of your glowing camps to raise a village.',
  },
  cantBuild: 'Nowhere to build one, or you cannot pay for it.',
  hintEvent: {
    gale: 'Gale: click a face-up island to blow the storm there, or send it off the map.',
    expedition: 'Expedition: click a glowing face-down island beside one of your bridges.',
  } as Partial<Record<CardKey, string>>,
  cancel: 'Cancel',
  drawers: { market: 'Market', trade: 'Trade', cards: 'Cards' },
  cardsCount: (n: number) => `Cards (${n})`,
  endTurn: 'End turn',

  // Cards.
  marketLabel: 'Card market',
  emptySlot: 'Empty slot',
  buy: 'Buy',
  buyLabel: (name: string, cost: string) => `Buy ${name} (${cost})`,
  play: 'Play',
  playLabel: (name: string) => `Play ${name}`,
  yourCards: 'Your cards',
  noCards: 'No cards yet. Buy them at the market.',
  eventUsed: 'One event a turn: you have played yours.',
  kinds: { charter: 'Charter', event: 'Event', monument: 'Monument' },
  cardNames: {
    skyFerry: 'Sky Ferry',
    crystalLens: 'Crystal Lens',
    granary: 'Granary',
    tradeGuild: 'Trade Guild',
    stormWard: 'Storm Ward',
    prospector: 'Prospector',
    timberMill: 'Timber Mill',
    tailwind: 'Tailwind',
    windfall: 'Windfall',
    gale: 'Gale',
    expedition: 'Expedition',
    levy: 'Levy',
    skyShrine: 'Sky Shrine',
    greatBeacon: 'Great Beacon',
  } satisfies Record<CardKey, string>,
  cardText: {
    skyFerry: 'Once a turn, a bridge costs only 1 timber.',
    crystalLens: 'Once a turn, one nudge is free.',
    granary: 'You may keep 14 resources.',
    tradeGuild: 'The trading post gives you 1 for 2.',
    stormWard: 'The storm does not stop your buildings.',
    prospector: 'Flipping a tile gives you 2 gold.',
    timberMill: 'When you collect timber, take 1 more.',
    tailwind: 'Build up to 2 bridges free.',
    windfall: 'Take any 2 resources (not gold).',
    gale: 'Move the storm.',
    expedition: 'Flip a face-down tile beside one of your bridges and take its gold.',
    levy: 'Each other player gives you 1 resource of their choice.',
    skyShrine: 'Worth 1 point.',
    greatBeacon: 'Worth 2 points.',
  } satisfies Record<CardKey, string>,
  windfallTitle: 'Windfall: choose 2 resources',
  take: 'Take',

  // Trading post.
  postTitle: 'Trading post',
  postGive: 'Give',
  postGet: 'Get',
  postTrade: (rate: number) => `Trade ${rate} for 1`,

  // Returning resources at the end of the turn.
  discardTitle: 'Return resources',
  discardHint: (need: number, limit: number) => `You may keep ${limit}. Choose ${plural(need, 'resource', 'resources')} to return.`,
  returnOne: (r: string, left: number) => `Return a ${r} (${left} held)`,
  keepOne: (r: string) => `Keep the ${r}`,
  returning: 'Returning',
  confirm: 'Confirm',

  // Levy.
  levyTitle: 'Levy',
  levyHint: (who: string) => `${who} played Levy: give them 1 resource of your choice.`,
  give: (r: string) => `Give 1 ${r}`,

  // Trade offers.
  offerTitle: 'Offer a trade',
  youGive: 'You give',
  youWant: 'You want',
  to: 'To',
  everyone: 'Everyone',
  offer: 'Offer',
  offersLeft: (n: number) => `${plural(n, 'offer', 'offers')} left this turn`,
  more: (side: string, r: string) => `${side}: one more ${r}`,
  less: (side: string, r: string) => `${side}: one less ${r}`,
  offerText: (who: string, give: string, want: string) => `${who} offers ${give} for ${want}.`,
  answerTitle: 'Trade offer',
  accept: 'Accept',
  decline: 'Decline',
  cantAccept: (want: string) => `You need ${want} to accept.`,
  partnerTitle: 'Pick a partner',
  acceptedBy: (names: string) => `${names} accepted your offer.`,
  tradeWith: (who: string) => `Trade with ${who}`,
  cancelOffer: 'Cancel the offer',
  // What became of the player's offer.
  declined: (who: string) => `${who} declined.`,
  allDeclined: 'Everyone declined.',
  tradedWith: (who: string) => `Traded with ${who}.`,

  // The HUD.
  playersLabel: 'Players',
  bot: 'Bot',
  winner: 'Winner',
  waitingFor: (name: string) => `Waiting for ${name}`,
  points: (n: number) => plural(n, 'point', 'points'),
  pointsIcon: '★',
  handLabel: 'Resources',
  held: (r: string, n: number) => `${r} ${n}`,
  handTotal: (n: number, limit: number) => `${n} of ${limit} resources`,
  piecesLeft: (b: number, c: number, v: number) => `${plural(b, 'bridge', 'bridges')}, ${plural(c, 'camp', 'camps')} and ${plural(v, 'village', 'villages')} left`,
  cardsHeld: (n: number) => plural(n, 'card', 'cards'),
  banner: 'Holds the Pathfinder banner',
  revealLabel: 'Final standings',
  breakdown: (camps: number, villages: number, extra: number) =>
    `${plural(camps, 'camp', 'camps')}, ${plural(villages, 'village', 'villages')}${extra > 0 ? `, ${extra} from cards and banner` : ''}`,
  reason: {
    points: 'The first to 12 points on their own turn wins.',
  } as Record<string, string>,
};
