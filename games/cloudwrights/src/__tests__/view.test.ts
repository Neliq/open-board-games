import { describe, expect, it } from 'vitest';
import { hexKey } from '@obg/components/boards/hex';
import { createMatch, type PlayerId } from '@obg/engine';
import { ids } from '../constants';
import { cloudwrights } from '../definition';
import { ARCHIPELAGO } from '../map';

const s = createMatch(cloudwrights, { players: ['p0', 'p1', 'p2'], seed: 11 });
const view = (viewer: PlayerId | 'spectator') => cloudwrights.playerView!(s, viewer);
const zone = (st: typeof s, id: string) => st.table.zones[id]!.entities;

describe('player view', () => {
  it.each(['p0', 'spectator'] as const)('%s sees no face-down tile and no deck order', (viewer) => {
    const v = view(viewer);
    for (const h of ARCHIPELAGO.frontier) {
      const id = ids.frontier(hexKey(h));
      const [tile] = zone(s, id);
      expect(v.table.entities[tile!]).toBeUndefined();
      expect(zone(v, id)).toEqual([`hidden:${id}:0`]);
      expect(v.table.entities[`hidden:${id}:0`]!.props).toEqual({});
    }
    expect(zone(v, ids.DECK)).toHaveLength(26);
    for (const id of zone(s, ids.DECK)) expect(v.table.entities[id]).toBeUndefined();
    expect(v.ctx.rng).toEqual({ kind: 'redacted' });
  });

  it('shows the market, the face-up islands and the game state', () => {
    const v = view('p0');
    for (let i = 0; i < 4; i++) {
      const [card] = zone(s, ids.slot(i));
      expect(zone(v, ids.slot(i))).toEqual([card]);
      expect(v.table.entities[card!]).toEqual(s.table.entities[card!]);
    }
    for (const h of ARCHIPELAGO.core) {
      const [tile] = zone(s, ids.island(hexKey(h)));
      expect(zone(v, ids.island(hexKey(h)))).toEqual([tile]);
      expect(v.table.entities[tile!]).toEqual(s.table.entities[tile!]);
    }
    expect(v.g).toEqual(s.g);
  });
});
