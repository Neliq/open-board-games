import { describe, expect, it } from 'vitest';
import { createMatch } from '@obg/engine';
import { CARDS, NOBLES } from '../cards';
import { LEVELS, ids } from '../constants';
import { gemGuild } from '../definition';
import { marketCards } from '../queries';

const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);

describe('gem guild setup', () => {
  it.each([
    [2, 4],
    [3, 5],
    [4, 7],
  ])('%i players: %i gems of each colour, 5 gold, one noble more than players', (n, gems) => {
    const players = names(n);
    const s = createMatch(gemGuild, { players, seed: 1 });
    expect(s.g.supply).toEqual({ white: gems, blue: gems, green: gems, red: gems, black: gems, gold: 5 });
    expect(s.g.lastRound).toBe(false);
    for (const p of players) {
      expect(s.g.tokens[p]).toEqual({ white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 });
      expect(s.table.zones[ids.reserve(p)]).toMatchObject({ visibility: 'owner', owner: p, entities: [] });
      expect(s.table.zones[ids.tableau(p)]).toMatchObject({ visibility: 'public', entities: [] });
      expect(s.table.zones[ids.noblesOf(p)]).toMatchObject({ visibility: 'public', entities: [] });
    }
    expect(s.table.zones[ids.NOBLES]).toMatchObject({ visibility: 'public' });
    expect(s.table.zones[ids.NOBLES]!.entities).toHaveLength(n + 1);
    expect(s.table.zones[ids.NOBLES_UNUSED]).toMatchObject({ visibility: 'hidden' });
    expect(s.table.zones[ids.NOBLES_UNUSED]!.entities).toHaveLength(10 - (n + 1));
    expect(LEVELS.map((l) => s.table.zones[ids.deck(l)]!.entities.length)).toEqual([36, 26, 16]);
    for (const l of LEVELS) {
      expect(s.table.zones[ids.deck(l)]).toMatchObject({ visibility: 'hidden' });
      const market = marketCards(s, l);
      expect(market.every((c) => c !== null && CARDS[c]!.level === l)).toBe(true);
    }
    expect(s.ctx.currentPlayer).toBe('p0');
  });

  it('puts every card and noble on the table exactly once', () => {
    const s = createMatch(gemGuild, { players: names(3), seed: 2 });
    const placed = Object.values(s.table.zones).flatMap((z) => z.entities);
    expect(placed.sort()).toEqual([...Object.keys(CARDS), ...Object.keys(NOBLES)].sort());
    expect(s.table.entities['card:3:0']).toEqual({ id: 'card:3:0', type: 'card', props: CARDS['card:3:0'] });
    expect(s.table.entities['noble:0']).toEqual({ id: 'noble:0', type: 'noble', props: NOBLES['noble:0'] });
  });

  it('shuffles by seed', () => {
    const deal = (seed: number) => createMatch(gemGuild, { players: names(2), seed }).table.zones;
    expect(deal(5)).toEqual(deal(5));
    expect(deal(5)[ids.deck(1)]!.entities).not.toEqual(deal(6)[ids.deck(1)]!.entities);
  });

  it('seats 2 to 4 players', () => {
    expect(() => createMatch(gemGuild, { players: names(1), seed: 1 })).toThrow(/2-4 players/);
    expect(() => createMatch(gemGuild, { players: names(5), seed: 1 })).toThrow(/2-4 players/);
  });
});
