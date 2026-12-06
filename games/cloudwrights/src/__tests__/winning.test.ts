import { describe, expect, it } from 'vitest';
import { applyMove, createScenarioMatch, type GameState } from '@obg/engine';
import { cloudwrights } from '../definition';
import { BOARD } from '../map';
import { pointsOf } from '../queries';
import { arrange, type Arrangement } from '../scenarios';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
const table = (a: Arrangement): S =>
  createScenarioMatch<CloudwrightsG>(cloudwrights, {
    id: 'win',
    players: ['p0', 'p1'],
    seed: 5,
    setup: (d) => arrange(d, { phase: 'act', current: 'p0', dice: [2, 3], ...a }),
  });
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
const corner = (...hexes: string[]) => Object.keys(BOARD.corners).find((c) => sameSet(BOARD.corners[c]!.hexes, hexes))!;
const edge = (a: string, b: string) => Object.keys(BOARD.edges).find((e) => sameSet(BOARD.edges[e]!.hexes, [a, b]))!;

const EAST = corner('0,0', '1,0', '1,-1');
const C2 = corner('1,0', '2,-1', '2,0');
const far = Object.keys(BOARD.corners).filter((c) => BOARD.corners[c]!.hexes.every((h) => ['-1,0', '-1,1', '-2,1', '-2,2', '0,1', '-1,2'].includes(h)));
const camp = { owner: 'p0', kind: 'camp' } as const;
const setup = (villages: number): Arrangement => ({
  hands: { p0: { timber: 2, grain: 1 } },
  buildings: {
    [EAST]: camp,
    ...Object.fromEntries(far.slice(0, villages).map((c) => [c, { owner: 'p0', kind: 'village' as const }])),
    ...Object.fromEntries(far.slice(villages, villages + 2).map((c) => [c, camp])),
  },
  bridges: { [edge('1,0', '1,-1')]: 'p0', [edge('1,0', '2,-1')]: 'p0' },
});
const buildCamp = (s: S) => applyMove(cloudwrights, s, 'p0', { move: 'build', payload: { kind: 'camp', at: C2 } });

describe('winning', () => {
  it('reaching 12 points on your own turn ends the game with you as sole winner', () => {
    const s = table(setup(4));
    expect(pointsOf(s, 'p0')).toBe(11);
    expect(s.ctx.gameover).toBeUndefined();
    const r = buildCamp(s);
    if (!r.ok) throw new Error(r.error);
    expect(pointsOf(r.state, 'p0')).toBe(12);
    expect(r.state.ctx.gameover).toEqual({ winners: ['p0'], reason: 'points' });
  });

  it('11 points does not end the game, and the banner counts toward 12', () => {
    const s = table({ ...setup(3), banner: 'p0' });
    expect(pointsOf(s, 'p0')).toBe(3 * 2 + 3 + 2);
    const r = buildCamp(s);
    if (!r.ok) throw new Error(r.error);
    expect(pointsOf(r.state, 'p0')).toBe(12);
    expect(r.state.ctx.gameover?.winners).toEqual(['p0']);
    const short = table(setup(3));
    const r2 = buildCamp(short);
    if (!r2.ok) throw new Error(r2.error);
    expect(r2.state.ctx.gameover).toBeUndefined();
  });
});
