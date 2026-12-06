import { describe, expect, it } from 'vitest';
import { createScenarioMatch, runScript, type GameEvent } from '@obg/engine';
import { ids } from '../constants';
import { cloudwrights } from '../definition';
import { pointsOf } from '../queries';
import { arrange, cloudwrightsScenarios, type CloudwrightsScenarioId } from '../scenarios';
import type { CloudwrightsG } from '../state';

const run = (id: CloudwrightsScenarioId) => runScript(cloudwrights, cloudwrightsScenarios[id]);
const evts = (id: CloudwrightsScenarioId): GameEvent[] => run(id).flatMap((s) => s.events);
const final = (id: CloudwrightsScenarioId) => run(id).at(-1)!.state;

describe('cloudwrights scenarios', () => {
  it('every scenario builds and its whole script is legal', () => {
    for (const id of Object.keys(cloudwrightsScenarios) as CloudwrightsScenarioId[]) expect(() => run(id), id).not.toThrow();
  });

  it('use the scenario players and at least one move', () => {
    for (const [id, sc] of Object.entries(cloudwrightsScenarios)) {
      expect(sc.players).toEqual(['p0', 'p1']);
      expect(sc.script?.length ?? 0, id).toBeGreaterThanOrEqual(1);
    }
  });

  it('setup places in snake order; the second camps pay and the first roll is due', () => {
    const s = final('setup');
    expect(s.g.hands).toEqual({ p0: { grain: 1, crystal: 1 }, p1: { timber: 2, crystal: 1 } });
    expect(s.ctx.phase).toBe('roll');
    expect(s.ctx.currentPlayer).toBe('p0');
  });

  it('production pays only the roller', () => {
    expect(evts('production')).toContainEqual({ type: 'Produced', gains: { p0: { timber: 1, grain: 3 } } });
    expect(final('production').g.hands.p1).toEqual({});
  });

  it('nudge spends the gold and turns the 6 into a 5', () => {
    const s = final('nudge');
    expect(s.g.dice).toEqual([5, 4]);
    expect(s.g.hands.p0).toEqual({ stone: 1, grain: 3 });
  });

  it('storm follows a double and lands on the forest', () => {
    const [produce, storm] = run('storm');
    expect(produce!.state.ctx.phase).toBe('storm');
    expect(produce!.state.g.hands.p0).toEqual({ grain: 3 });
    expect(storm!.state.g.storm).toBe('-1,0');
  });

  it('explore flips the gold vein for 1 gold and takes the banner', () => {
    const e = evts('explore');
    expect(e).toContainEqual({ type: 'Flipped', hex: '2,-1', tile: { kind: 'gold', face: 6 }, player: 'p0' });
    expect(e).toContainEqual({ type: 'BannerTaken', player: 'p0' });
    expect(final('explore').g.hands.p0).toEqual({ gold: 1 });
  });

  it('trade swaps timber for grain', () => {
    const s = final('trade');
    expect(s.g.hands).toMatchObject({ p0: { timber: 1, grain: 1 }, p1: { grain: 1, timber: 1 } });
    expect(s.g.offer).toBeNull();
  });

  it('market buys the Sky Shrine with a gold and refills the slot', () => {
    const s = final('market');
    expect(s.table.zones[ids.cards('p0')]!.entities).toEqual(['card:skyShrine:0']);
    expect(s.g.hands.p0).toEqual({});
    expect(s.table.zones[ids.slot(0)]!.entities).toHaveLength(1);
  });

  it('levy makes p1 give a stone', () => {
    expect(evts('levy')).toContainEqual({ type: 'LevyPaid', from: 'p1', to: 'p0', resource: 'stone' });
  });

  it('hold-limit ends the turn on 10', () => {
    const s = final('hold-limit');
    expect(s.g.hands.p0).toEqual({ timber: 3, grain: 3, stone: 2, crystal: 2 });
    expect(s.ctx.currentPlayer).toBe('p1');
  });

  it('winning reaches 12 points and ends the game', () => {
    const s = final('winning');
    expect(pointsOf(s, 'p0')).toBe(12);
    expect(s.ctx.gameover).toEqual({ winners: ['p0'], reason: 'points' });
  });
});

describe('arrange market', () => {
  it('puts the named cards in the first slots and sends the old ones under the deck', () => {
    const fresh = createScenarioMatch<CloudwrightsG>(cloudwrights, { id: 't', players: ['p0', 'p1'] });
    const old = fresh.table.zones[ids.slot(0)]!.entities[0]!;
    const card = old === 'card:levy:0' ? 'card:levy:1' : 'card:levy:0';
    const s = createScenarioMatch<CloudwrightsG>(cloudwrights, {
      id: 't',
      players: ['p0', 'p1'],
      setup: (d) => arrange(d, { market: [card] }),
    });
    expect(s.table.zones[ids.slot(0)]!.entities).toEqual([card]);
    expect(s.table.zones[ids.DECK]!.entities[0]).toBe(old);
    for (let i = 0; i < 4; i++) expect(s.table.zones[ids.slot(i)]!.entities).toHaveLength(1);
  });
});
