import { describe, expect, it } from 'vitest';
import { FROG_COLORS } from '../../src';
import { BANK_Y, FROG_HEIGHT, bankSlot, frogRestPositions, padPosition, poolSlot } from '../layout';
import { scenario } from './fixtures';

describe('layout', () => {
  it('puts all 5 frogs on distinct bank slots at bank height at setup', () => {
    const rest = frogRestPositions(scenario());
    const keys = new Set(FROG_COLORS.map((c) => rest[c].join(',')));
    expect(keys.size).toBe(5);
    for (const c of FROG_COLORS) {
      expect(rest[c]).toEqual(bankSlot(c));
      expect(rest[c][1]).toBe(BANK_Y);
    }
  });

  it('stacks blue on top of green on a1', () => {
    const rest = frogRestPositions(scenario({ pads: { a1: ['green', 'blue'] } }));
    const pad = padPosition('a1');
    expect([rest.green[0], rest.green[2]]).toEqual([pad[0], pad[2]]);
    expect(rest.green[1]).toBe(pad[1]);
    expect(rest.blue[1]).toBeCloseTo(rest.green[1] + FROG_HEIGHT);
    expect([rest.blue[0], rest.blue[2]]).toEqual([pad[0], pad[2]]);
  });

  it('places pads downstream along +x and pool slots in a row off the river', () => {
    expect(padPosition('lotus')[0]).toBeGreaterThan(padPosition('a1')[0]);
    const slots = [0, 1, 2, 3, 4].map((i) => poolSlot(i, 5));
    for (let i = 1; i < slots.length; i++) expect(slots[i]![0]).toBeGreaterThan(slots[i - 1]![0]);
    for (const s of slots) expect(Math.abs(s[2])).toBeGreaterThan(2);
  });
});
