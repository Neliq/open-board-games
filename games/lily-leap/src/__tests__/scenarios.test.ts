import { describe, expect, it } from 'vitest';
import { createScenarioMatch, entitiesIn, runScript, type GameEvent } from '@obg/engine';
import { lilyLeap } from '../definition';
import { arrange, lilyLeapScenarios, type LilyLeapScenarioId } from '../scenarios';
import type { LilyLeapG } from '../state';

const run = (id: LilyLeapScenarioId) => runScript(lilyLeap, lilyLeapScenarios[id]);
const finalStack = (id: LilyLeapScenarioId, zone: string): string[] => {
  const steps = run(id);
  return entitiesIn(steps[steps.length - 1]!.state.table, zone).map((e) => e.id);
};
const evts = (id: LilyLeapScenarioId): GameEvent[] => run(id).flatMap((s) => s.events);

describe('lily leap scenarios', () => {
  it('every scenario builds and its whole script is legal', () => {
    for (const id of Object.keys(lilyLeapScenarios) as LilyLeapScenarioId[]) {
      expect(() => run(id)).not.toThrow();
    }
  });
  it('setup has no script', () => expect(run('setup')).toEqual([]));
  it('first-hop leaves the bank alone', () => {
    expect(evts('first-hop').find((e) => e.type === 'GroupMoved')).toMatchObject({
      from: 'bank',
      frogs: [expect.any(String)],
    });
  });
  it('carry-stack moves two frogs', () => {
    expect(
      evts('carry-stack').some((e) => e.type === 'GroupMoved' && (e.frogs as string[]).length >= 2),
    ).toBe(true);
  });
  it('carry-stack leaves the frog below behind and lands on top of the waiting frog', () => {
    expect(finalStack('carry-stack', 'pad:a1')).toEqual(['frog:yellow']);
    expect(finalStack('carry-stack', 'pad:a3')).toEqual(['frog:green', 'frog:red', 'frog:blue']);
    // passes over cracked a2 without landing on it
    expect(evts('carry-stack').map((e) => e.type)).not.toContain('PadSank');
  });
  it('first-hop ends with blue alone on a1', () => {
    expect(finalStack('first-hop', 'pad:a1')).toEqual(['frog:blue']);
    expect(finalStack('first-hop', 'bank')).toHaveLength(4);
  });
  it('fork ends on x2', () => expect(finalStack('fork', 'pad:x2')).toEqual(['frog:green']));
  it('reach-lotus ends with green on the lotus and p0 winning', () => {
    expect(finalStack('reach-lotus', 'pad:lotus')).toEqual(['frog:green']);
    const steps = run('reach-lotus');
    expect(steps[steps.length - 1]!.state.ctx.gameover?.winners).toEqual(['p0']);
  });
  it('fork takes the upper channel', () => {
    expect(
      evts('fork').some((e) => e.type === 'GroupMoved' && (e.path as string[]).includes('x1')),
    ).toBe(true);
  });
  it('crack-sink sinks and washes back', () => {
    expect(evts('crack-sink').map((e) => e.type)).toEqual(
      expect.arrayContaining(['PadSank', 'StackWashedBack']),
    );
  });
  it('crack-sink ends with both frogs washed back onto a1, a2 sunk', () => {
    expect(finalStack('crack-sink', 'pad:a1')).toEqual(['frog:blue', 'frog:green']);
    expect(finalStack('crack-sink', 'pad:a2')).toEqual([]);
    const steps = run('crack-sink');
    expect(steps[steps.length - 1]!.state.g.sunk).toEqual(['a2']);
  });
  it('back-die takes a ↩', () => {
    expect(evts('back-die')).toContainEqual(expect.objectContaining({ type: 'DieTaken', value: -1 }));
  });
  it('back-die returns the frog and its rider from the first pad to the bank', () => {
    expect(finalStack('back-die', 'pad:a1')).toEqual([]);
    expect([...finalStack('back-die', 'bank')].sort()).toEqual(
      ['frog:blue', 'frog:green', 'frog:purple', 'frog:red', 'frog:yellow'].sort(),
    );
    expect(evts('back-die').find((e) => e.type === 'GroupMoved')).toMatchObject({
      from: 'a1',
      frogs: ['frog:blue', 'frog:yellow'],
    });
  });
  it('reach-lotus wins', () => {
    expect(evts('reach-lotus').some((e) => e.type === 'GameWon')).toBe(true);
  });
  it('every scenario uses the scenario players and at most 3 moves', () => {
    for (const [id, sc] of Object.entries(lilyLeapScenarios)) {
      expect(sc.players).toEqual(['p0', 'p1']);
      expect(sc.script?.length ?? 0).toBeLessThanOrEqual(3);
      if (id !== 'setup') expect(sc.script?.length ?? 0).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('arrange', () => {
  const build = (a: Parameters<typeof arrange>[1]) =>
    createScenarioMatch<LilyLeapG>(lilyLeap, {
      id: 't',
      players: ['p0', 'p1'],
      setup: (d) => arrange(d, a),
    });

  it('places a stack bottom to top and leaves the rest on the bank', () => {
    const s = build({ stacks: { a1: ['red', 'blue'] } });
    expect(s.table.zones['pad:a1']!.entities).toEqual(['frog:red', 'frog:blue']);
    expect(s.table.zones['bank']!.entities).toHaveLength(3);
  });
  it('sets dice, pool, roles, current, landings and sunk', () => {
    const s = build({
      dice: { green: -1, blue: 2 },
      pool: ['green', 'blue', 'red'],
      roles: { p0: 'green', p1: 'red' },
      current: 'p1',
      landings: { a2: 1 },
      sunk: ['y3'],
    });
    const die = (c: string) => entitiesIn(s.table, 'pool').find((e) => e.id === `die:${c}`);
    expect(die('green')!.props.faceIndex).toBe(5);
    expect(die('blue')!.props.faceIndex).toBe(2);
    expect([...s.table.zones['pool']!.entities].sort()).toEqual(['die:blue', 'die:green', 'die:red']);
    expect(s.table.zones['used']!.entities).toHaveLength(2);
    expect(s.table.zones['secret:p0']!.entities).toEqual(['role:green']);
    expect(s.table.zones['secret:p1']!.entities).toEqual(['role:red']);
    expect(s.table.zones['roles:unused']!.entities).toHaveLength(3);
    expect(s.ctx.currentPlayer).toBe('p1');
    expect(s.g.landings).toEqual({ a2: 1 });
    expect(s.g.sunk).toEqual(['y3']);
  });
  it('turns continue from the arranged current player', () => {
    const r = run('first-hop');
    expect(r[0]!.state.ctx.currentPlayer).toBe('p1');
  });
});
