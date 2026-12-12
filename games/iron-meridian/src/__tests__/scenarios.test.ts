import { describe, expect, it } from 'vitest';
import { runScript, type GameEvent } from '@obg/engine';
import { ironMeridian } from '../definition';
import { ironMeridianScenarios, type IronMeridianScenarioId } from '../scenarios';

const run = (id: IronMeridianScenarioId) => runScript(ironMeridian, ironMeridianScenarios[id]);
const evts = (id: IronMeridianScenarioId): GameEvent[] => run(id).flatMap((s) => s.events);

describe('iron meridian scenarios', () => {
  it('every scenario builds and its whole script is legal', () => {
    for (const id of Object.keys(ironMeridianScenarios) as IronMeridianScenarioId[]) expect(() => run(id), id).not.toThrow();
  });

  it('show what their captions say', () => {
    expect(evts('claim').filter((e) => e.type === 'RouteClaimed').map((e) => e.points)).toEqual([4, 4]);
    expect(evts('ferry')[0]).toMatchObject({ type: 'RouteClaimed', wilds: 2, points: 7 });
    expect(evts('tunnel')).toContainEqual(expect.objectContaining({ type: 'TunnelRevealed', extra: 2 }));
    expect(evts('tickets')).toContainEqual({ type: 'TicketsKept', player: 'p0', kept: 1, returned: 2 });
    const end = run('last-round');
    expect(end[0]!.events).toContainEqual({ type: 'LastRound', player: 'p0' });
    const last = end.at(-1)!.state;
    expect(last.ctx.gameover).toBeDefined();
    expect(last.g.final!.p0!.tickets[0]!.done).toBe(true);
    expect(last.g.final!.p1!.tickets[0]!.done).toBe(false);
  });
});
