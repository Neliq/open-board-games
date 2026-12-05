import { describe, expect, it } from 'vitest';
import { createScenarioMatch, runScript } from '@obg/engine';
import { gemGuild, gemGuildScenarios, ids, type GemGuildG } from '../../src';
import { DURATIONS, planAnimations, reducedDurations, type AnimPlan } from '../animations';
import { own, play, table, viewOf } from './fixtures';

const kinds = (plans: AnimPlan[]) => plans.map((p) => p.kind);

describe('planAnimations', () => {
  it('flies taken gems from the supply tops onto the player piles, then hands the turn over', () => {
    const s = table({ tokens: { p0: { white: 1 } } });
    const { before, pending } = play(s, { move: 'takeGems', payload: { gems: ['white', 'blue', 'green'] } });
    const plans = planAnimations(before, pending.events, DURATIONS, pending.next);
    expect(plans).toEqual([
      {
        kind: 'chips',
        toPlayer: true,
        chips: [
          { token: 'white', from: 2, to: 1 },
          { token: 'blue', from: 3, to: 0 },
          { token: 'green', from: 3, to: 0 },
        ],
        duration: DURATIONS.chips,
      },
      { kind: 'handover', duration: DURATIONS.handover },
    ]);
  });

  it('a pair leaves from the top two chips and lands on top of each other', () => {
    const { before, pending } = play(table(), { move: 'takeGems', payload: { gems: ['red', 'red'] } });
    expect(planAnimations(before, pending.events)[0]).toMatchObject({
      chips: [
        { token: 'red', from: 3, to: 0 },
        { token: 'red', from: 2, to: 1 },
      ],
    });
  });

  it('returns tokens past ten from the player piles, counting the gems just taken', () => {
    const s = table({ tokens: { p0: { white: 2, blue: 2, green: 2, red: 2, black: 1 } } });
    const { before, pending } = play(s, { move: 'takeGems', payload: { gems: ['green', 'red', 'black'], discard: ['green', 'white'] } });
    const plans = planAnimations(before, pending.events, DURATIONS, pending.next);
    expect(kinds(plans)).toEqual(['chips', 'chips', 'handover']);
    expect(plans[1]).toEqual({
      kind: 'chips',
      toPlayer: false,
      chips: [
        // p0's tokens came out of the 4-a-colour supply. Green: p0 had 2 and took 1, so its top chip
        // (index 2) goes back onto the single green left in the supply.
        { token: 'green', from: 2, to: 1 },
        { token: 'white', from: 1, to: 2 },
      ],
      duration: DURATIONS.chips,
    });
  });

  it('reserves a face-up card into the next reserve place, takes a gold and deals into the same slot', () => {
    const s = table({ market: { 'market:2:1': 'card:2:25' }, reserve: { p0: ['card:3:0'] } });
    const { before, pending, state } = play(s, { move: 'reserve', payload: { card: 'card:2:25' } });
    const plans = planAnimations(before, pending.events, DURATIONS, pending.next);
    expect(kinds(plans)).toEqual(['card', 'chips', 'card', 'handover']);
    expect(plans[0]).toMatchObject({
      object: 'card:2:25',
      from: { kind: 'market', level: 2, slot: 1 },
      to: { kind: 'reserve', index: 1 },
      faceUp: true,
    });
    expect(plans[1]).toMatchObject({ toPlayer: true, chips: [{ token: 'gold', from: 4, to: 0 }] });
    const dealt = state.table.zones[ids.slot(2, 1)]!.entities[0]!;
    expect(plans[2]).toMatchObject({
      object: null,
      face: { id: dealt, props: state.table.entities[dealt]!.props },
      from: { kind: 'deck', level: 2, count: 26 },
      to: { kind: 'market', level: 2, slot: 1 },
      faceUp: true,
      duration: DURATIONS.deal,
    });
  });

  it('turns a reserved card face down for anyone but its owner', () => {
    const s = table({ market: { 'market:2:1': 'card:2:25' } });
    const { before, pending } = play(s, { move: 'reserve', payload: { card: 'card:2:25' } }, 'spectator');
    expect(planAnimations(before, pending.events, DURATIONS, pending.next)[0]).toMatchObject({ object: 'card:2:25', faceUp: false });
  });

  it('a blind reserve flies a back from the deck, turned up only for its owner', () => {
    const s = table();
    const mine = play(s, { move: 'reserve', payload: { card: 'deck:3' } });
    const card = mine.state.table.zones[ids.reserve('p0')]!.entities[0]!;
    expect(planAnimations(mine.before, mine.pending.events, DURATIONS, mine.pending.next)[0]).toMatchObject({
      object: null,
      face: { id: card },
      from: { kind: 'deck', level: 3, count: 16 },
      to: { kind: 'reserve', index: 0 },
      faceUp: true,
    });
    const theirs = play(s, { move: 'reserve', payload: { card: 'deck:3' } }, 'p1');
    const plan = planAnimations(theirs.before, theirs.pending.events, DURATIONS, theirs.pending.next)[0];
    expect(plan).toMatchObject({ object: null, face: null, faceUp: false });
    expect(JSON.stringify(plan)).not.toContain(card);
  });

  it('pays first, then moves the bought card to the top of its bonus pile', () => {
    const sc = gemGuildScenarios.buy;
    const s = createScenarioMatch<GemGuildG>(gemGuild, sc);
    const { before, pending } = play(s, sc.script![0]!);
    const plans = planAnimations(before, pending.events, DURATIONS, pending.next);
    expect(kinds(plans)).toEqual(['chips', 'card', 'card', 'handover']);
    expect(plans[0]).toMatchObject({ toPlayer: false, chips: [{ token: 'blue' }, { token: 'green' }, { token: 'black' }, { token: 'gold' }] });
    // card:2:0 has a white bonus; p0 had no white cards yet.
    expect(plans[1]).toMatchObject({ object: 'card:2:0', from: { kind: 'market', level: 2, slot: 0 }, to: { kind: 'pile', gem: 'white', index: 0 } });
  });

  it('buying a reserved card slides the later ones over', () => {
    const s = table({ reserve: { p0: ['card:1:0', 'card:3:1', 'card:3:2'] }, tokens: { p0: { blue: 1, green: 1, red: 1 } } });
    const { before, pending } = play(s, { move: 'buy', payload: { card: 'card:1:0' } });
    expect(planAnimations(before, pending.events, DURATIONS, pending.next)[1]).toMatchObject({
      object: 'card:1:0',
      hide: null,
      from: { kind: 'reserve', index: 0 },
      to: { kind: 'pile', gem: 'white', index: 0 },
      shift: [
        { id: 'card:3:1', index: 0 },
        { id: 'card:3:2', index: 1 },
      ],
    });
  });

  it('a spectator sees the last back leave and the bought card turn up', () => {
    const s = table({ reserve: { p0: ['card:1:0', 'card:3:1'] }, tokens: { p0: { blue: 1, green: 1, red: 1 } } });
    const { before, pending } = play(s, { move: 'buy', payload: { card: 'card:1:0' } }, 'spectator');
    expect(planAnimations(before, pending.events, DURATIONS, pending.next)[1]).toMatchObject({
      object: null,
      hide: `hidden:${ids.reserve('p0')}:1`,
      face: { id: 'card:1:0' },
      from: { kind: 'reserve', index: 1 },
      faceUp: true,
      shift: [],
    });
  });

  it('a noble leaves the row for the player after the purchase that earned it', () => {
    const sc = gemGuildScenarios.noble;
    const s = createScenarioMatch<GemGuildG>(gemGuild, sc);
    const { before, pending } = play(s, sc.script![0]!);
    const plans = planAnimations(before, pending.events, DURATIONS, pending.next);
    expect(kinds(plans)).toEqual(['chips', 'card', 'card', 'noble', 'handover']);
    expect(plans[3]).toEqual({ kind: 'noble', noble: 'noble:0', row: ['noble:0', 'noble:6', 'noble:8'], to: 0, duration: DURATIONS.noble });
  });

  it('marks the last round, and celebrates last when the game ends', () => {
    const sc = gemGuildScenarios['last-round'];
    const steps = runScript<GemGuildG>(gemGuild, sc);
    const v0 = viewOf(createScenarioMatch<GemGuildG>(gemGuild, sc), 'spectator');
    expect(kinds(planAnimations(v0, steps[0]!.events))).toContain('lastRound');
    const v1 = viewOf(steps[0]!.state, 'spectator');
    const last = planAnimations(v1, steps[1]!.events);
    expect(last.at(-1)).toEqual({ kind: 'celebrate', winners: ['p0'], duration: DURATIONS.celebrate });
    expect(kinds(last)).not.toContain('handover');
  });

  it('keeps the celebration last even if events follow GameWon, and ignores unknown events', () => {
    const v = own(table());
    const plans = planAnimations(v, [
      { type: 'GameWon', winners: ['p1'], reason: 'points' },
      { type: 'GemsTaken', player: 'p0', gems: ['white'] },
      { type: 'Nope' },
    ]);
    expect(kinds(plans)).toEqual(['chips', 'celebrate']);
  });
});

describe('durations', () => {
  it('reduced motion is never slower, and the area does not slide', () => {
    const r = reducedDurations();
    for (const k of Object.keys(DURATIONS) as (keyof typeof DURATIONS)[]) expect(r[k], k).toBeLessThanOrEqual(DURATIONS[k]);
    expect(DURATIONS.celebrate).toBeLessThanOrEqual(3);
    const { before, pending } = play(table(), { move: 'takeGems', payload: { gems: ['white', 'blue', 'green'] } });
    const plans = planAnimations(before, pending.events, r, pending.next);
    expect(plans.map((p) => p.duration)).toEqual([r.chips]);
  });
});
