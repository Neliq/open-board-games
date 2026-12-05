import type { GameState } from '@obg/engine';
import { hexToPixel, type GraphBoard, type NodeId } from '@obg/components/boards/graph';
import { stackOffset } from '@obg/components/stack/layout';
import type { Vec3 } from '@obg/renderer';
import { BOARDS, FROG_COLORS, GOAL, START, boardOf, frogNode, ids, type FrogColor, type LilyLeapG } from '../src';

/** Hex "size" (center to corner) of a lily pad, in world units. */
export const PAD_SIZE = 1;
/** Height of a pad's top surface (HexBoard pads are 0.2 tall, resting on y = 0). */
export const PAD_TOP = 0.2;
/** Vertical distance between two stacked frogs. */
export const FROG_HEIGHT = 0.42;
export const DIE_SIZE = 0.8;

/** Top of the island's grass, where the river is cut and the dice tray stands. */
export const GRASS_TOP = 0.3;
/**
 * The plank dock the bank frogs stand on: it juts from the near-left shore into the start of the
 * river, beside the first pad. `top` is the deck surface.
 */
export const DOCK = { x0: -1.6, x1: 0.8, z0: -2.3, z1: 2.3, top: 0.4 };
/** Frogs at the bank stand on the dock deck, side by side. */
export const BANK_Y = DOCK.top;

const BANK_X = (DOCK.x0 + DOCK.x1) / 2;
const BANK_SPACING = 0.78;
const POOL_Z = 4.1;
const POOL_SPACING = 1.25;
/** Thickness of the tray's floor board; dice rest on top of it. */
export const TRAY_FLOOR = 0.12;

export function padPosition(board: GraphBoard, n: NodeId): Vec3 {
  const node = board.nodes[n];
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
  const board = boardOf(view);
  for (const c of FROG_COLORS) {
    const node = frogNode(view.table, c);
    if (node === START) {
      out[c] = bankSlot(c);
      continue;
    }
    const [x, y, z] = padPosition(board, node);
    const index = view.table.zones[ids.pad(node)]?.entities.indexOf(ids.frog(c)) ?? 0;
    out[c] = [x, y + stackOffset(Math.max(0, index), FROG_HEIGHT), z];
  }
  return out;
}

/**
 * Where the Golden Lotus stands. Every map shares the island: the bank at hex (0,0), the Lotus at
 * (12,0) and its pads within one row of the main line (the board tests hold maps to this).
 */
export const LOTUS_POSITION: Vec3 = padPosition(BOARDS.river, GOAL);

/** Center x of the river (bank to lotus). */
export const RIVER_CENTER_X = (padPosition(BOARDS.river, START)[0] + LOTUS_POSITION[0]) / 2;

/** Every pad position of every map: the island, river channel and cameras are fitted to all of them. */
export const ALL_PAD_POSITIONS: Vec3[] = Object.values(BOARDS).flatMap((b) => Object.keys(b.nodes).map((n) => padPosition(b, n)));

/** The wooden dice tray on the near shore, centred on the river; `center[1]` is the shore surface. */
export const TRAY: { center: Vec3; width: number; depth: number } = {
  center: [RIVER_CENTER_X, GRASS_TOP, POOL_Z],
  width: 6.8,
  depth: 1.7,
};

/** Slot `i` of `n` in the dice row on the tray. */
export function poolSlot(i: number, n: number): Vec3 {
  return [RIVER_CENTER_X + (i - (n - 1) / 2) * POOL_SPACING, GRASS_TOP + TRAY_FLOOR + DIE_SIZE / 2, POOL_Z];
}

/** World-space bounds of the playing area (dock, every map's river pads and dice tray). */
export function tableBounds(): { min: Vec3; max: Vec3 } {
  const xs: number[] = [DOCK.x0, DOCK.x1, TRAY.center[0] - TRAY.width / 2, TRAY.center[0] + TRAY.width / 2];
  const zs: number[] = [DOCK.z0, DOCK.z1, TRAY.center[2] - TRAY.depth / 2, TRAY.center[2] + TRAY.depth / 2];
  for (const [x, , z] of ALL_PAD_POSITIONS) {
    xs.push(x - PAD_SIZE, x + PAD_SIZE);
    zs.push(z - PAD_SIZE, z + PAD_SIZE);
  }
  return {
    min: [Math.min(...xs), 0, Math.min(...zs)],
    max: [Math.max(...xs), 1, Math.max(...zs)],
  };
}
