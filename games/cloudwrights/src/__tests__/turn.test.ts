import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, enumerateLegal, type GameState, type MoveResult } from '@obg/engine';
import { total } from '@obg/components/resources';
import { cloudwrights } from '../definition';
import { holdLimit } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
const table = (a: Arrangement = {}, tweak: (d: S) => void = () => {}): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'turn',
    players: ['p0', 'p1', 'p2'],
    seed: 5,
    setup: (d) => {
      arrange(d, { phase: 'act', current: 'p0', dice: [2, 3], ...a });
      tweak(d);
    },
  });
const ok = (r: MoveResult<CloudwrightsG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const fail = (r: MoveResult<CloudwrightsG>) => {
  if (r.ok) throw new Error('expected a rejection');
  return r.error;
};
const end = (s: S, payload: unknown = {}) => applyMove(cloudwrights, s, 'p0', { move: 'endTurn', payload });

// 12 cards held.
const full = { timber: 4, grain: 3, stone: 2, crystal: 2, gold: 1 };

describe('end of turn', () => {
  it('over the limit needs a discard of exactly the excess, from held resources', () => {
    const s = table({ hands: { p0: full } });
    expect(fail(end(s))).toMatch(/exactly 2/);
    expect(fail(end(s, { discard: { timber: 1 } }))).toMatch(/exactly 2/);
    expect(fail(end(s, { discard: { timber: 3 } }))).toMatch(/exactly 2/);
    expect(fail(end(s, { discard: { stone: 1, crystal: 2 } }))).toMatch(/exactly 2/);
    expect(fail(end(s, { discard: { gold: 2 } }))).toMatch(/hold/);
    const r = ok(end(s, { discard: { timber: 1, gold: 1 } }));
    expect(r.state.g.hands.p0).toEqual({ timber: 3, grain: 3, stone: 2, crystal: 2 });
    expect(r.events).toContainEqual({ type: 'Discarded', player: 'p0', bag: { timber: 1, gold: 1 } });
  });

  it('under the limit, a non-empty discard is rejected', () => {
    const s = table({ hands: { p0: { timber: 3 } } });
    expect(fail(end(s, { discard: { timber: 1 } }))).toMatch(/nothing is discarded/);
    ok(end(s, { discard: {} }));
    ok(end(s));
  });

  it('a Granary raises the limit to 14', () => {
    const s = table({ hands: { p0: { timber: 12 } }, cards: { p0: ['card:granary:0'] } });
    expect(holdLimit(s, 'p0')).toBe(14);
    ok(end(s));
    expect(total(s.g.hands.p0!)).toBe(12);
  });

  it('passes the turn: the next player starts in roll with a clean slate', () => {
    const s = table({ hands: { p0: { timber: 1 } } }, (d) => {
      d.g.turn.lensUsed = true;
      d.g.turn.offers = 2;
    });
    const r = ok(end(s));
    expect(r.state.ctx.currentPlayer).toBe('p1');
    expect(r.state.ctx.phase).toBe('roll');
    expect(r.state.g.dice).toBeNull();
    expect(r.state.g.offer).toBeNull();
    expect(r.state.g.turn).toEqual({ offers: 0, eventPlayed: false, ferryUsed: false, lensUsed: false, freeBridges: 0 });
  });

  it('enumerates every discard that fits the excess', () => {
    const s = table({ hands: { p0: { timber: 11, gold: 1 } } });
    const moves = enumerateLegal(cloudwrights, s, 'p0').filter((m) => m.move === 'endTurn');
    expect(moves.map((m) => m.payload)).toEqual([{ discard: { timber: 2 } }, { discard: { timber: 1, gold: 1 } }]);
  });

  it('a full turn cycles roll, nudge, produce, act and on to the next player', () => {
    let s = table({ phase: 'roll', dice: null });
    s = ok(applyMove(cloudwrights, s, 'p0', { move: 'roll', payload: {} })).state;
    s = ok(applyMove(cloudwrights, s, 'p0', { move: 'produce', payload: {} })).state;
    if (s.ctx.phase === 'storm') s = ok(applyMove(cloudwrights, s, 'p0', { move: 'moveStorm', payload: { hex: null } })).state;
    expect(s.ctx.phase).toBe('act');
    s = ok(end(s)).state;
    expect(s.ctx).toMatchObject({ currentPlayer: 'p1', phase: 'roll' });
  });
});
