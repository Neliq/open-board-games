import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, enumerateLegal, type GameState, type MoveResult } from '@obg/engine';
import { cloudwrights } from '../definition';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
const table = (a: Arrangement = {}, players = ['p0', 'p1', 'p2']): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'trade',
    players,
    seed: 5,
    setup: (d) => arrange(d, { phase: 'act', current: 'p0', dice: [2, 3], ...a }),
  });
const ok = (r: MoveResult<CloudwrightsG>) => {
  if (!r.ok) throw new Error(`expected ok, got: ${r.error}`);
  return r;
};
const fail = (r: MoveResult<CloudwrightsG>) => {
  if (r.ok) throw new Error('expected a rejection');
  return r.error;
};
const mv = (s: S, p: string, move: string, payload: object) => applyMove(cloudwrights, s, p, { move, payload });
const post = (s: S, to: string = 'all', give: object = { timber: 1 }, want: object = { grain: 1 }) =>
  mv(s, 'p0', 'offer', { give, want, to });

describe('trading post', () => {
  it('takes 3 of a base resource for 1 of any', () => {
    const s = table({ hands: { p0: { timber: 4 } } });
    const r = ok(mv(s, 'p0', 'bankTrade', { give: 'timber', get: 'gold' }));
    expect(r.state.g.hands.p0).toEqual({ timber: 1, gold: 1 });
    expect(r.events).toContainEqual({ type: 'BankTraded', player: 'p0', give: 'timber', get: 'gold' });
    expect(fail(mv(s, 'p0', 'bankTrade', { give: 'timber', get: 'timber' }))).toMatch(/different/);
    expect(fail(mv(table({ hands: { p0: { timber: 2 } } }), 'p0', 'bankTrade', { give: 'timber', get: 'grain' }))).toMatch(/3 timber/);
  });

  it('takes 2 with a Trade Guild', () => {
    const s = table({ hands: { p0: { stone: 2 } }, cards: { p0: ['card:tradeGuild:0'] } });
    expect(ok(mv(s, 'p0', 'bankTrade', { give: 'stone', get: 'crystal' })).state.g.hands.p0).toEqual({ crystal: 1 });
  });

  it('cannot give gold', () => {
    const s = table({ hands: { p0: { gold: 6 } } });
    expect(mv(s, 'p0', 'bankTrade', { give: 'gold', get: 'grain' }).ok).toBe(false);
    expect(enumerateLegal(cloudwrights, s, 'p0').filter((m) => m.move === 'bankTrade')).toEqual([]);
  });
});

describe('player offers', () => {
  const hands = { p0: { timber: 2 }, p1: { grain: 1 }, p2: { grain: 1, gold: 1 } };

  it('an offer to all asks the others in seat order', () => {
    const r = ok(post(table({ hands })));
    expect(r.state.g.offer).toEqual({ from: 'p0', give: { timber: 1 }, want: { grain: 1 }, to: ['p1', 'p2'], accepted: [] });
    expect(r.state.ctx.awaiting?.players).toEqual(['p1', 'p2']);
    expect(r.state.g.turn.offers).toBe(1);
    expect(r.events).toContainEqual(expect.objectContaining({ type: 'OfferMade', from: 'p0' }));
    // Seat order starts after the active player.
    const s1 = table({ hands, current: 'p1' });
    expect(ok(mv(s1, 'p1', 'offer', { give: { grain: 1 }, want: { timber: 1 }, to: 'all' })).state.g.offer?.to).toEqual(['p2', 'p0']);
  });

  it('rejects bad offers', () => {
    const s = table({ hands });
    expect(fail(post(s, 'p0'))).toMatch(/yourself/);
    expect(fail(post(s, 'all', { timber: 3 }))).toMatch(/do not have/);
    expect(fail(post(s, 'all', { timber: 1 }, { timber: 1 }))).toMatch(/both sides/);
    expect(fail(post(s, 'p9'))).toMatch(/unknown player/);
  });

  it('cannot accept without the wanted resources, but may decline', () => {
    const s = ok(post(table({ hands }), 'p2')).state;
    const none = ok(post(table({ hands: { ...hands, p2: {} } }), 'p2')).state;
    expect(fail(mv(none, 'p2', 'answer', { accept: true }))).toBe('cannot accept without the wanted resources');
    expect(enumerateLegal(cloudwrights, none, 'p2')).toEqual([{ move: 'answer', payload: { accept: false } }]);
    expect(ok(mv(s, 'p2', 'answer', { accept: true })).state.g.offer?.accepted).toEqual(['p2']);
  });

  it('only the awaited player answers', () => {
    const s = ok(post(table({ hands }))).state;
    expect(mv(s, 'p2', 'answer', { accept: false }).ok).toBe(false);
    expect(mv(s, 'p0', 'answer', { accept: false }).ok).toBe(false);
  });

  it('closes when everyone declines, and the active player acts again', () => {
    let s = ok(post(table({ hands }))).state;
    s = ok(mv(s, 'p1', 'answer', { accept: false })).state;
    expect(s.g.offer).not.toBeNull();
    const r = ok(mv(s, 'p2', 'answer', { accept: false }));
    expect(r.state.g.offer).toBeNull();
    expect(r.events).toContainEqual({ type: 'OfferClosed' });
    expect(r.state.ctx.awaiting).toBeUndefined();
    ok(mv(r.state, 'p0', 'endTurn', {}));
  });

  it('a single named player declining closes the offer', () => {
    const s = ok(post(table({ hands }), 'p1')).state;
    expect(ok(mv(s, 'p1', 'answer', { accept: false })).state.g.offer).toBeNull();
  });

  it('with two acceptances the active player picks one and hands swap exactly', () => {
    let s = ok(post(table({ hands }))).state;
    s = ok(mv(s, 'p1', 'answer', { accept: true })).state;
    s = ok(mv(s, 'p2', 'answer', { accept: true })).state;
    expect(s.g.offer?.accepted).toEqual(['p1', 'p2']);
    expect(fail(mv(s, 'p0', 'pickPartner', { partner: 'p0' }))).toMatch(/did not accept/);
    expect(mv(s, 'p1', 'pickPartner', { partner: 'p1' }).ok).toBe(false);
    const r = ok(mv(s, 'p0', 'pickPartner', { partner: 'p2' }));
    expect(r.state.g.hands).toMatchObject({ p0: { timber: 1, grain: 1 }, p1: { grain: 1 }, p2: { timber: 1, gold: 1 } });
    expect(r.state.g.hands.p2!.grain ?? 0).toBe(0);
    expect(r.state.g.offer).toBeNull();
    expect(r.events).toContainEqual({ type: 'Traded', from: 'p0', to: 'p2', give: { timber: 1 }, want: { grain: 1 } });
  });

  it('the active player may pick nobody', () => {
    let s = ok(post(table({ hands }), 'p1')).state;
    s = ok(mv(s, 'p1', 'answer', { accept: true })).state;
    expect(ok(mv(s, 'p0', 'pickPartner', { partner: null })).state.g.offer).toBeNull();
  });

  it('allows three offers a turn and rejects a fourth', () => {
    let s = table({ hands });
    for (let i = 0; i < 3; i++) {
      s = ok(post(s, 'p1')).state;
      s = ok(mv(s, 'p1', 'answer', { accept: false })).state;
    }
    expect(s.g.turn.offers).toBe(3);
    expect(fail(post(s, 'p1'))).toMatch(/at most 3/);
  });

  it('blocks every other act move while an offer awaits a pick', () => {
    const rich = { timber: 5, grain: 5, stone: 5, crystal: 5 };
    let s = ok(post(table({ hands: { ...hands, p0: rich } }), 'p1')).state;
    s = ok(mv(s, 'p1', 'answer', { accept: true })).state;
    expect(fail(mv(s, 'p0', 'build', { kind: 'bridge', at: 'x' }))).toBe('settle the open offer first');
    expect(fail(mv(s, 'p0', 'endTurn', {}))).toBe('settle the open offer first');
    expect(fail(mv(s, 'p0', 'bankTrade', { give: 'timber', get: 'gold' }))).toBe('settle the open offer first');
    expect(fail(post(s, 'p1'))).toBe('settle the open offer first');
    expect(enumerateLegal(cloudwrights, s, 'p0').map((m) => m.move).sort()).toEqual(['pickPartner', 'pickPartner']);
  });

  it('treats gold as an ordinary resource', () => {
    const h = { p0: { timber: 1 }, p1: { gold: 5 } };
    const s = ok(post(table({ hands: h }), 'p1', { timber: 1 }, { grain: 1 })).state;
    expect(fail(mv(s, 'p1', 'answer', { accept: true }))).toMatch(/wanted/);
    const g = ok(post(table({ hands: h }), 'p1', { timber: 1 }, { gold: 2 })).state;
    expect(ok(mv(g, 'p1', 'answer', { accept: true })).state.g.offer?.accepted).toEqual(['p1']);
  });
});
