import { describe, expect, it } from 'vitest';
import { edgesOf } from '@obg/components/boards/hex';
import { createMatch, enumerateLegal, type MoveRequest, type PlayerId } from '@obg/engine';
import { cloudwrights, type CloudwrightsG } from '../../src';
import { IDLE, effective, moveFor, targetsFor, type Mode } from '../selection';
import { C, E, legal, midGame, table, viewOf, type S } from './fixtures';

/** The `field` of every legal `move` whose payload passes `keep`, deduplicated and sorted. */
function legalField(s: S, p: PlayerId, move: string, field: string, keep: (pl: Record<string, unknown>) => boolean = () => true): string[] {
  const out = enumerateLegal(cloudwrights, s, p)
    .filter((m) => m.move === move)
    .map((m) => m.payload as Record<string, unknown>)
    .filter(keep)
    .map((pl) => pl[field])
    .filter((v): v is string => typeof v === 'string');
  return [...new Set(out)].sort();
}
const sorted = (xs: string[]) => [...xs].sort();

describe('targetsFor', () => {
  const rich = { timber: 4, stone: 4, grain: 4, crystal: 2 };

  it.each(['bridge', 'camp', 'village'] as const)('lights exactly the legal spots for a %s', (kind) => {
    // Two bridges out from the camp leave room for a second camp two corners away.
    const s = midGame({ hands: { p0: rich }, buildings: { [C[0]!]: { owner: 'p0', kind: 'camp' } }, bridges: { [E[1]!]: 'p0', [E[2]!]: 'p0' } });
    const view = viewOf(s, 'p0');
    const lit = targetsFor(view, 'p0', kind);
    expect(lit.length).toBeGreaterThan(0);
    expect(sorted(lit)).toEqual(legalField(view, 'p0', 'build', 'at', (pl) => pl['kind'] === kind));
    for (const at of lit) expect(legal(s, 'p0', moveFor(kind, at)), at).toBe(true);
  });

  it('lights nothing for a piece the player cannot pay for', () => {
    const view = viewOf(midGame({ hands: { p0: {} } }), 'p0');
    expect(targetsFor(view, 'p0', 'bridge')).toEqual([]);
    expect(targetsFor(view, 'p0', 'idle')).toEqual([]);
  });

  it('lights the face-up tiles for the storm', () => {
    const s = midGame({ phase: 'storm', dice: [3, 3], storm: '0,0' });
    const view = viewOf(s, 'p0');
    const lit = targetsFor(view, 'p0', 'storm');
    expect(sorted(lit)).toEqual(legalField(view, 'p0', 'moveStorm', 'hex'));
    expect(lit).not.toContain('0,0');
    expect(legal(s, 'p0', moveFor('storm', lit[0]!))).toBe(true);
  });

  it('lights the tiles an event may target', () => {
    // A bridge between a core island and the face-down one at (2,-1).
    const s = midGame({ cards: { p0: ['card:gale:0', 'card:expedition:0'] }, bridges: { [E[1]!]: 'p0', [edgesOf({ q: 1, r: -1 })[0]!]: 'p0' } });
    const view = viewOf(s, 'p0');
    for (const card of ['card:gale:0', 'card:expedition:0']) {
      const lit = targetsFor(view, 'p0', 'event', card);
      expect(lit.length, card).toBeGreaterThan(0);
      expect(sorted(lit), card).toEqual(legalField(view, 'p0', 'playEvent', 'hex', (pl) => pl['card'] === card));
      expect(legal(s, 'p0', moveFor('event', lit[0]!, card)), card).toBe(true);
    }
  });

  it('places an opening camp by its corner, then its bridge by an edge of that corner', () => {
    const s = createMatch<CloudwrightsG>(cloudwrights, { players: ['p0', 'p1'], seed: 4 });
    const p = s.ctx.currentPlayer;
    const view = viewOf(s, p);
    const corners = targetsFor(view, p, 'place');
    expect(sorted(corners)).toEqual(legalField(view, p, 'place', 'corner'));
    const corner = corners[0]!;
    const edges = targetsFor(view, p, 'place', corner);
    expect(sorted(edges)).toEqual(legalField(view, p, 'place', 'edge', (pl) => pl['corner'] === corner));
    expect(legal(s, p, moveFor('place', edges[0]!, corner))).toBe(true);
  });

  it('lights nothing for a player who is not the one to act', () => {
    const view = viewOf(midGame({ hands: { p0: rich } }), 'p1');
    expect(targetsFor(view, 'p1', 'bridge')).toEqual([]);
  });
});

describe('effective', () => {
  it('asks for placements in the opening and for the storm after a double, whatever was chosen', () => {
    const opening = createMatch<CloudwrightsG>(cloudwrights, { players: ['p0', 'p1'], seed: 4 });
    expect(effective(opening, IDLE)).toEqual({ mode: 'place' });
    expect(effective(opening, { mode: 'place', extra: C[0] })).toEqual({ mode: 'place', extra: C[0] });
    expect(effective(midGame({ phase: 'storm', dice: [3, 3] }), { mode: 'bridge' })).toEqual({ mode: 'storm' });
    expect(effective(midGame(), { mode: 'bridge' })).toEqual({ mode: 'bridge' });
    expect(effective(table({ phase: 'roll', current: 'p0' }), { mode: 'bridge' })).toEqual(IDLE);
  });
});

describe('moveFor', () => {
  it('builds the move for each mode', () => {
    const cases: [Mode, string, string | undefined, MoveRequest][] = [
      ['bridge', 'e:x', undefined, { move: 'build', payload: { kind: 'bridge', at: 'e:x' } }],
      ['village', 'c:x', undefined, { move: 'build', payload: { kind: 'village', at: 'c:x' } }],
      ['storm', '1,0', undefined, { move: 'moveStorm', payload: { hex: '1,0' } }],
      ['event', '2,0', 'card:gale:1', { move: 'playEvent', payload: { card: 'card:gale:1', hex: '2,0' } }],
      ['place', 'e:y', 'c:y', { move: 'place', payload: { corner: 'c:y', edge: 'e:y' } }],
    ];
    for (const [mode, target, extra, want] of cases) expect(moveFor(mode, target, extra)).toEqual(want);
    expect(() => moveFor('idle', 'c:x')).toThrow();
  });
});
