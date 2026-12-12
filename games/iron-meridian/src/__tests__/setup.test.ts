import { describe, expect, it } from 'vitest';
import { createMatch } from '@obg/engine';
import { MARKET_SIZE, STARTING_HAND, TRAINS, ids } from '../constants';
import { ironMeridian } from '../definition';
import { CITIES, ROUTES } from '../map';
import { TICKETS } from '../tickets';
import { CARD_COLORS } from '../setup';

describe('map and tickets', () => {
  it('routes join known cities, doubles pair up both ways, ferries are gray', () => {
    for (const r of Object.values(ROUTES)) {
      expect(CITIES[r.a] && CITIES[r.b], r.id).toBeTruthy();
      if (r.twin) expect(ROUTES[r.twin]!.twin).toBe(r.id);
      if (r.ferry > 0) expect(r.color).toBe('gray');
    }
  });

  it('has 6 long tickets worth 19 or more and 40 regular ones worth 5 to 13', () => {
    const t = Object.values(TICKETS);
    expect(t.filter((x) => x.long).map((x) => x.points).every((p) => p >= 19)).toBe(true);
    expect(t.filter((x) => !x.long).map((x) => x.points).every((p) => p >= 5 && p <= 13)).toBe(true);
    expect(t.filter((x) => x.long)).toHaveLength(6);
    expect(t).toHaveLength(46);
  });
});

describe('setup', () => {
  it('deals 4 cards, 5 face up, a long ticket and 3 more to choose from', () => {
    const s = createMatch(ironMeridian, { players: ['a', 'b', 'c'], seed: 4 });
    expect(CARD_COLORS).toHaveLength(110);
    for (const p of ['a', 'b', 'c']) {
      expect(s.table.zones[ids.hand(p)]!.entities).toHaveLength(STARTING_HAND);
      const offer = s.table.zones[ids.offer(p)]!.entities;
      expect(offer).toHaveLength(4);
      expect(offer.filter((id) => id.startsWith('long:'))).toHaveLength(1);
      expect(s.g.trains[p]).toBe(TRAINS);
    }
    const faceUp = Array.from({ length: MARKET_SIZE }, (_, i) => s.table.zones[ids.slot(i)]!.entities.length);
    expect(faceUp).toEqual([1, 1, 1, 1, 1]);
    expect(s.ctx.phase).toBe('pick');
    expect(s.ctx.currentPlayer).toBe('a');
    expect(s.table.zones[ids.BOX]!.entities).toHaveLength(3);
  });
});
