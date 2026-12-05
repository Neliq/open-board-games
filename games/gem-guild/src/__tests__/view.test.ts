import { describe, expect, it } from 'vitest';
import { applyMove, createMatch, createScenarioMatch, type GameState, type MoveResult, type PlayerId } from '@obg/engine';
import { LEVELS, ids } from '../constants';
import { gemGuild } from '../definition';
import { marketCards } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { GemGuildG } from '../state';

type S = GameState<GemGuildG>;

const table = (a: Arrangement): S =>
  createScenarioMatch<GemGuildG>(gemGuild, { id: 'view', players: ['p0', 'p1'], seed: 1, setup: (d) => arrange(d, a) });
const ok = (r: MoveResult<GemGuildG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const zone = (s: S, id: string) => s.table.zones[id]!.entities;
const view = (s: S, viewer: PlayerId | 'spectator') => gemGuild.playerView!(s, viewer);
const VIEWERS = ['p0', 'p1', 'spectator'] as const;

describe('player view', () => {
  const s = table({ reserve: { p0: ['card:3:0'], p1: ['card:3:1', 'card:3:2'] } });

  it('shows reserved cards only to their owner', () => {
    const v0 = view(s, 'p0');
    expect(zone(v0, ids.reserve('p0'))).toEqual(['card:3:0']);
    expect(zone(v0, ids.reserve('p1'))).toEqual(['hidden:reserve:p1:0', 'hidden:reserve:p1:1']);
    expect(v0.table.entities['card:3:1']).toBeUndefined();
    expect(v0.table.entities['card:3:2']).toBeUndefined();
    const spec = view(s, 'spectator');
    expect(zone(spec, ids.reserve('p0'))).toEqual(['hidden:reserve:p0:0']);
    expect(spec.table.entities['card:3:0']).toBeUndefined();
  });

  it('hides the decks and unused nobles from everyone, but not the market, nobles or tokens', () => {
    for (const viewer of VIEWERS) {
      const v = view(s, viewer);
      for (const l of LEVELS) {
        expect(zone(v, ids.deck(l))).toHaveLength(zone(s, ids.deck(l)).length);
        for (const id of zone(s, ids.deck(l))) expect(v.table.entities[id], `${viewer} ${id}`).toBeUndefined();
        expect(marketCards(v, l)).toEqual(marketCards(s, l));
      }
      expect(zone(v, ids.NOBLES_UNUSED).every((id) => id.startsWith('hidden:'))).toBe(true);
      expect(zone(v, ids.NOBLES)).toEqual(zone(s, ids.NOBLES));
      expect(v.g).toEqual(s.g);
      expect(v.ctx.rng).toEqual({ kind: 'redacted' });
    }
  });

  it('a blind reserve never names the card to the other players', () => {
    const r = ok(applyMove(gemGuild, createMatch(gemGuild, { players: ['p0', 'p1'], seed: 4 }), 'p0', { move: 'reserve', payload: { card: 'deck:1' } }));
    const [card] = zone(r.state, ids.reserve('p0'));
    expect(r.events[0]).toEqual({ type: 'CardReserved', player: 'p0', level: 1, card: null, gold: true });
    expect(JSON.stringify(r.events)).not.toContain(card);
    expect(JSON.stringify(view(r.state, 'p1'))).not.toContain(`"${card}"`);
    expect(zone(view(r.state, 'p0'), ids.reserve('p0'))).toEqual([card]);
  });

  it('shows everything but the decks once the game is over', () => {
    const end = ok(
      applyMove(gemGuild, table({ reserve: { p0: ['card:3:0'], p1: ['card:3:1'] }, lastRound: true, current: 'p1' }), 'p1', {
        move: 'takeGems',
        payload: { gems: ['white', 'blue', 'green'] },
      }),
    ).state;
    expect(end.ctx.gameover).toBeDefined();
    for (const viewer of VIEWERS) {
      const v = view(end, viewer);
      expect(zone(v, ids.reserve('p0'))).toEqual(['card:3:0']);
      expect(zone(v, ids.reserve('p1'))).toEqual(['card:3:1']);
      expect(zone(v, ids.NOBLES_UNUSED)).toEqual(zone(end, ids.NOBLES_UNUSED));
      for (const l of LEVELS) expect(zone(v, ids.deck(l)).every((id) => id.startsWith('hidden:'))).toBe(true);
      expect(v.ctx.rng).toEqual({ kind: 'redacted' });
    }
  });
});
