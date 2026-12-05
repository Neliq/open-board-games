import type { GameState } from '@obg/engine';
import { hexToPixel, type NodeId } from '@obg/components/boards/graph';
import { stackOffset } from '@obg/components/stack/layout';
import type { Vec3 } from '@obg/renderer';
import { BOARD, FROG_COLORS, frogNode, ids, type FrogColor, type LilyLeapG } from '../src';

/** Hex "size" (center to corner) of a lily pad, in world units. */
export const PAD_SIZE = 1;
/** Height of a pad's top surface (HexBoard pads are 0.2 tall, resting on y = 0). */
export const PAD_TOP = 0.2;
/** Vertical distance between two stacked frogs. */
export const FROG_HEIGHT = 0.42;
/** The bank is a flat shore at pad height; frogs there stand side by side. */
export const BANK_Y = PAD_TOP;
export const DIE_SIZE = 0.8;

const BANK_X = -0.55;
const BANK_SPACING = 0.78;
const POOL_Z = 3.8;
const POOL_SPACING = 1.25;

export function padPosition(n: NodeId): Vec3 {
  const node = BOARD.nodes[n];
  if (!node) throw new Error(`Unknown pad ${n}`);
  const { x, z } = hexToPixel(node.hex, PAD_SIZE);
  return [x, PAD_TOP, z];
}

/** Bank frogs line up along the shore in color order, never stacked. */
export function bankSlot(c: FrogColor): Vec3 {
  const i = FROG_COLORS.indexOf(c);
  return [BANK_X, BANK_Y, (i - (FROG_COLORS.length - 1) / 2) * BANK_SPACING];
}

export function frogRestPositions(view: GameState<LilyLeapG>): Record<FrogColor, Vec3> {
  const out = {} as Record<FrogColor, Vec3>;
  for (const c of FROG_COLORS) {
    const node = frogNode(view.table, c);
    if (node === BOARD.start) {
      out[c] = bankSlot(c);
      continue;
    }
    const [x, y, z] = padPosition(node);
    const index = view.table.zones[ids.pad(node)]?.entities.indexOf(ids.frog(c)) ?? 0;
    out[c] = [x, y + stackOffset(Math.max(0, index), FROG_HEIGHT), z];
  }
  return out;
}

/** Center x of the river (bank to lotus). */
export const RIVER_CENTER_X = (padPosition(BOARD.start)[0] + padPosition(BOARD.goal)[0]) / 2;

/** Slot `i` of `n` in the dice row on the near side of the river. */
export function poolSlot(i: number, n: number): Vec3 {
  return [RIVER_CENTER_X + (i - (n - 1) / 2) * POOL_SPACING, DIE_SIZE / 2, POOL_Z];
}

/** World-space bounds of the playing area (river, bank and dice row). */
export function tableBounds(): { min: Vec3; max: Vec3 } {
  const xs: number[] = [BANK_X - 0.6];
  const zs: number[] = [POOL_Z + DIE_SIZE];
  for (const n of Object.keys(BOARD.nodes)) {
    const [x, , z] = padPosition(n);
    xs.push(x - PAD_SIZE, x + PAD_SIZE);
    zs.push(z - PAD_SIZE, z + PAD_SIZE);
  }
  return {
    min: [Math.min(...xs), 0, Math.min(...zs)],
    max: [Math.max(...xs), 1, Math.max(...zs)],
  };
}
