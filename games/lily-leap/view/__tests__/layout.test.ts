import { describe, expect, it } from 'vitest';
import { BOARDS, FROG_COLORS } from '../../src';
import { DOCK, TRAY } from '../island';
import { BANK_Y, DIE_SIZE, FROG_HEIGHT, TRAY_FLOOR, bankSlot, frogRestPositions, padPosition, poolSlot, tableBounds } from '../layout';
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
    const pad = padPosition(BOARDS.river, 'a1');
    expect([rest.green[0], rest.green[2]]).toEqual([pad[0], pad[2]]);
    expect(rest.green[1]).toBe(pad[1]);
    expect(rest.blue[1]).toBeCloseTo(rest.green[1] + FROG_HEIGHT);
    expect([rest.blue[0], rest.blue[2]]).toEqual([pad[0], pad[2]]);
  });

  it('places pads downstream along +x and pool slots in a row off the river', () => {
    expect(padPosition(BOARDS.river, 'lotus')[0]).toBeGreaterThan(padPosition(BOARDS.river, 'a1')[0]);
    const slots = [0, 1, 2, 3, 4].map((i) => poolSlot(i, 5));
    for (let i = 1; i < slots.length; i++) expect(slots[i]![0]).toBeGreaterThan(slots[i - 1]![0]);
    for (const s of slots) expect(Math.abs(s[2])).toBeGreaterThan(2);
  });

  it('stands bank frogs on the dock top, inside the dock', () => {
    expect(BANK_Y).toBe(DOCK.top);
    for (const c of FROG_COLORS) {
      const [x, y, z] = bankSlot(c);
      expect(y).toBe(DOCK.top);
      expect(x).toBeGreaterThanOrEqual(DOCK.x0);
      expect(x).toBeLessThanOrEqual(DOCK.x1);
      expect(z).toBeGreaterThanOrEqual(DOCK.z0);
      expect(z).toBeLessThanOrEqual(DOCK.z1);
    }
  });

  it('rests the dice on the tray floor', () => {
    for (let i = 0; i < 5; i++) expect(poolSlot(i, 5)[1]).toBeCloseTo(TRAY.center[1] + TRAY_FLOOR + DIE_SIZE / 2);
  });

  it("bounds the dock, the tray and every map's pads", () => {
    const { min, max } = tableBounds();
    expect(min[0]).toBeLessThanOrEqual(DOCK.x0);
    expect(min[2]).toBeLessThanOrEqual(DOCK.z0);
    expect(max[2]).toBeGreaterThanOrEqual(DOCK.z1);
    expect(max[0]).toBeGreaterThanOrEqual(TRAY.center[0] + TRAY.width / 2);
    expect(max[2]).toBeGreaterThanOrEqual(TRAY.center[2] + TRAY.depth / 2);
    for (const [x, , z] of Object.values(BOARDS).flatMap((b) => Object.keys(b.nodes).map((n) => padPosition(b, n)))) {
      expect(x - 1).toBeGreaterThanOrEqual(min[0]);
      expect(x + 1).toBeLessThanOrEqual(max[0]);
      expect(z - 1).toBeGreaterThanOrEqual(min[2]);
      expect(z + 1).toBeLessThanOrEqual(max[2]);
    }
  });
});
