import ReactThreeTestRenderer from '@react-three/test-renderer';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { edgesOf } from '@obg/components/boards/hex';
import { CloudwrightsScene } from '../CloudwrightsTable';
import { DURATIONS, planSteps } from '../steps';
import { C, E, midGame, play, table, viewOf } from './fixtures';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** p0 can lay a bridge from a core island onto the face-down one at (2,-1). */
const ONTO_FRONTIER = edgesOf({ q: 1, r: -1 })[0]!;
const explorer = () =>
  midGame({
    hands: { p0: { timber: 1, stone: 1 } },
    buildings: { [C[0]!]: { owner: 'p0', kind: 'camp' } },
    bridges: { [E[1]!]: 'p0', [edgesOf({ q: 1, r: -1 })[5]!]: 'p0' },
  });

describe('planSteps', () => {
  it('tumbles the dice that were rolled', () => {
    const { before, events, state } = play(table({ phase: 'roll', current: 'p0' }), 'p0', { move: 'roll', payload: {} });
    expect(planSteps(events, before)).toEqual([{ kind: 'roll', dice: state.g.dice, duration: DURATIONS.roll }]);
  });

  it('floats each harvest from its tile to the building that collects it', () => {
    // C[0] touches (0,0), (1,0) and (1,-1).
    const tiles = { '0,0': { kind: 'forest', face: 4 }, '1,0': { kind: 'fields', face: 6 }, '1,-1': { kind: 'quarry', face: 5 } } as const;
    const at = (dice: [number, number], kind: 'camp' | 'village') =>
      midGame({ phase: 'nudge', dice, tiles, buildings: { [C[0]!]: { owner: 'p0', kind } }, bridges: {} });
    const { before, events } = play(at([4, 2], 'village'), 'p0', { move: 'produce', payload: {} });
    expect(planSteps(events, before)).toEqual([
      { kind: 'harvest', player: 'p0', sources: [{ hex: '0,0', corner: C[0], resource: 'timber', count: 2 }], duration: DURATIONS.harvest },
    ]);
    // A roll that pays nothing shows nothing.
    const dry = play(at([1, 1], 'camp'), 'p0', { move: 'produce', payload: {} });
    expect(planSteps(dry.events, dry.before)).toEqual([]);
  });

  it('drops a new bridge in, then flips the face-down tile it reaches', () => {
    const { before, events } = play(explorer(), 'p0', { move: 'build', payload: { kind: 'bridge', at: ONTO_FRONTIER } });
    const flipped = events.find((e) => e.type === 'Flipped')!;
    expect(planSteps(events, before)).toEqual([
      { kind: 'build', piece: 'bridge', at: ONTO_FRONTIER, player: 'p0', duration: DURATIONS.build },
      { kind: 'flip', hex: '2,-1', tile: flipped.tile, player: 'p0', duration: DURATIONS.flip },
    ]);
  });

  it('drops a village onto the camp it replaces', () => {
    const s = midGame({ hands: { p0: { stone: 2, grain: 2, crystal: 1 } } });
    const { before, events } = play(s, 'p0', { move: 'build', payload: { kind: 'village', at: C[0]! } });
    expect(planSteps(events, before)).toEqual([{ kind: 'build', piece: 'village', at: C[0], player: 'p0', duration: DURATIONS.build }]);
  });

  it('drifts the storm from where it was, following every move in the batch', () => {
    const { before, events } = play(midGame({ phase: 'storm', dice: [3, 3], storm: '1,0' }), 'p0', { move: 'moveStorm', payload: { hex: '0,0' } });
    expect(planSteps(events, before)).toEqual([{ kind: 'storm', from: '1,0', to: '0,0', duration: DURATIONS.storm }]);
    expect(planSteps([...events, { type: 'StormMoved', hex: null }], before).map((st) => (st.kind === 'storm' ? [st.from, st.to] : null))).toEqual([
      ['1,0', '0,0'],
      ['0,0', null],
    ]);
  });

  it('sends traded goods across between the two players', () => {
    const s = midGame({ hands: { p0: { timber: 2 }, p1: { crystal: 1 } } });
    const offered = play(s, 'p0', { move: 'offer', payload: { give: { timber: 2 }, want: { crystal: 1 }, to: 'p1' } }).state;
    const accepted = play(offered, 'p1', { move: 'answer', payload: { accept: true } }).state;
    const { before, events } = play(accepted, 'p0', { move: 'pickPartner', payload: { partner: 'p1' } });
    expect(planSteps(events, before)).toEqual([{ kind: 'trade', from: 'p0', to: 'p1', give: ['timber', 'timber'], want: ['crystal'], duration: DURATIONS.trade }]);
  });

  it('shows nothing for events without a picture', () => {
    const before = viewOf(midGame(), 'p0');
    expect(planSteps([{ type: 'OfferMade' }, { type: 'Nope' }, { type: 'Built', kind: 'castle', at: C[2] }, { type: 'Rolled', dice: 'six' }], before)).toEqual([]);
  });

  it('takes no time under reduced motion', () => {
    const { before, events } = play(explorer(), 'p0', { move: 'build', payload: { kind: 'bridge', at: ONTO_FRONTIER } });
    const calm = planSteps(events, before, true);
    expect(calm.map((st) => st.kind)).toEqual(['build', 'flip']);
    expect(calm.map((st) => st.duration)).toEqual([0, 0]);
    const roll = play(table({ phase: 'roll', current: 'p0' }), 'p0', { move: 'roll', payload: {} });
    expect(planSteps(roll.events, roll.before, true).map((st) => st.duration)).toEqual([0]);
  });
});

describe('an animation batch', () => {
  it('calls onAnimationsDone at once when there is nothing to show', async () => {
    const view = viewOf(midGame(), 'p0');
    const done = vi.fn();
    const r = await ReactThreeTestRenderer.create(
      createElement(CloudwrightsScene, { view, pending: { events: [{ type: 'OfferMade' }], next: view }, canAct: false, onMove: () => {}, onAnimationsDone: done }),
    );
    expect(done).toHaveBeenCalledTimes(1);
    await r.unmount();
  });
});
