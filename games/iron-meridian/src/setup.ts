import { addEntity, addZone, createTable, moveEntities } from '@obg/engine';
import type { PlayerId, Rng, Table } from '@obg/engine';
import {
  CARDS_PER_COLOR,
  COLORS,
  MARKET_SIZE,
  START_TICKETS,
  STARTING_HAND,
  TRAINS,
  WILD,
  WILD_CARDS,
  ids,
  type CardColor,
} from './constants';
import type { IronMeridianG } from './state';
import { TICKETS } from './tickets';
import { sweepMarket } from './cards';

/** The 110 train cards: 12 of each colour and 14 engines. */
export const CARD_COLORS: readonly CardColor[] = [
  ...COLORS.flatMap((c) => Array<CardColor>(CARDS_PER_COLOR).fill(c)),
  ...Array<CardColor>(WILD_CARDS).fill(WILD),
];

export function setupIronMeridian(a: { players: PlayerId[]; rng: Rng }): { table: Table; g: IronMeridianG } {
  const t = createTable();
  addZone(t, { id: ids.DECK, ordered: true, visibility: 'hidden' });
  addZone(t, { id: ids.DISCARD, ordered: true, visibility: 'public' });
  for (let i = 0; i < MARKET_SIZE; i++) addZone(t, { id: ids.slot(i), ordered: false, visibility: 'public' });
  addZone(t, { id: ids.REVEAL, ordered: true, visibility: 'public' });
  addZone(t, { id: ids.TUNNEL, ordered: true, visibility: 'public' });
  addZone(t, { id: ids.TICKETS, ordered: true, visibility: 'hidden' });
  addZone(t, { id: ids.BOX, ordered: false, visibility: 'hidden' });
  for (const p of a.players) {
    addZone(t, { id: ids.hand(p), ordered: true, visibility: 'owner', owner: p });
    addZone(t, { id: ids.offer(p), ordered: true, visibility: 'owner', owner: p });
    addZone(t, { id: ids.tickets(p), ordered: true, visibility: 'owner', owner: p });
  }

  // Ids say nothing about colour: hidden cards keep their secret.
  a.rng.shuffle(CARD_COLORS).forEach((color, n) => addEntity(t, { id: `card:${n}`, type: 'card', props: { color } }, ids.DECK));
  const top = (zone: string) => t.zones[zone]!.entities.at(-1)!;
  for (const p of a.players) {
    for (let i = 0; i < STARTING_HAND; i++) moveEntities(t, [top(ids.DECK)], ids.hand(p));
  }
  for (let i = 0; i < MARKET_SIZE; i++) moveEntities(t, [top(ids.DECK)], ids.slot(i));

  const ticketIds = Object.keys(TICKETS);
  const longs = a.rng.shuffle(ticketIds.filter((id) => TICKETS[id]!.long));
  const regular = a.rng.shuffle(ticketIds.filter((id) => !TICKETS[id]!.long));
  for (const id of longs) addEntity(t, { id, type: 'ticket', props: { ...TICKETS[id]! } }, ids.BOX);
  for (const id of regular) addEntity(t, { id, type: 'ticket', props: { ...TICKETS[id]! } }, ids.TICKETS);
  a.players.forEach((p, i) => {
    moveEntities(t, [longs[i]!], ids.offer(p));
    for (let k = 0; k < START_TICKETS; k++) moveEntities(t, [top(ids.TICKETS)], ids.offer(p));
  });

  const each = <V>(v: V) => Object.fromEntries(a.players.map((p) => [p, v]));
  const g: IronMeridianG = {
    routes: {},
    stations: {},
    trains: each(TRAINS),
    score: each(0),
    tunnel: null,
    finalTurns: null,
    final: null,
  };
  // Three engines face up at the start sweep the market too.
  sweepMarket(t, a.rng, () => {});
  return { table: t, g };
}
