import { EngineError, addEntity, addZone, createTable, moveEntities } from '@obg/engine';
import type { PlayerId, Rng, Table } from '@obg/engine';
import { CARDS, NOBLES } from './cards';
import { GEM_SUPPLY, GOLD, GOLD_SUPPLY, LEVELS, MARKET_SIZE, TOKENS, ids } from './constants';
import type { GemGuildG, TokenCounts } from './state';

/** Gem tokens of every colour plus gold for a table of `players`. */
export function startingSupply(players: number): TokenCounts {
  const gems = GEM_SUPPLY[players];
  if (gems === undefined) throw new EngineError(`Gem Guild has no supply for ${players} players`);
  return Object.fromEntries(TOKENS.map((t) => [t, t === GOLD ? GOLD_SUPPLY : gems])) as TokenCounts;
}

export function setupGemGuild(a: { players: PlayerId[]; rng: Rng }): { table: Table; g: GemGuildG } {
  const t = createTable();
  for (const level of LEVELS) {
    addZone(t, { id: ids.deck(level), ordered: true, visibility: 'hidden' });
    for (let i = 0; i < MARKET_SIZE; i++) addZone(t, { id: ids.slot(level, i), ordered: false, visibility: 'public' });
  }
  addZone(t, { id: ids.NOBLES, ordered: true, visibility: 'public' });
  addZone(t, { id: ids.NOBLES_UNUSED, ordered: false, visibility: 'hidden' });
  for (const p of a.players) {
    addZone(t, { id: ids.reserve(p), ordered: true, visibility: 'owner', owner: p });
    addZone(t, { id: ids.tableau(p), ordered: true, visibility: 'public' });
    addZone(t, { id: ids.noblesOf(p), ordered: true, visibility: 'public' });
  }

  for (const level of LEVELS) {
    const deck = ids.deck(level);
    const cards = a.rng.shuffle(Object.keys(CARDS).filter((id) => CARDS[id]!.level === level));
    for (const id of cards) addEntity(t, { id, type: 'card', props: { ...CARDS[id]! } }, deck);
    // Deal from the top of the deck (the end of the zone) into the slots, left to right.
    for (let i = 0; i < MARKET_SIZE; i++) moveEntities(t, [t.zones[deck]!.entities.at(-1)!], ids.slot(level, i));
  }

  a.rng.shuffle(Object.keys(NOBLES)).forEach((id, i) => {
    addEntity(t, { id, type: 'noble', props: { ...NOBLES[id]! } }, i <= a.players.length ? ids.NOBLES : ids.NOBLES_UNUSED);
  });

  const empty = Object.fromEntries(TOKENS.map((k) => [k, 0])) as TokenCounts;
  return {
    table: t,
    g: {
      supply: startingSupply(a.players.length),
      tokens: Object.fromEntries(a.players.map((p) => [p, { ...empty }])),
      lastRound: false,
    },
  };
}
