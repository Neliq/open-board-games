import { buildHexBoard, type Hex, type HexBoard } from '@obg/components/boards/hex';

const hexes = (...qr: [number, number][]): Hex[] => qr.map(([q, r]) => ({ q, r }));

/**
 * The Archipelago: a face-up core (the centre and its six neighbours) and 14 face-down frontier
 * positions around it. Sky gaps at (2,-2), (-2,0) and (0,2) and five outliers at distance 3 keep the
 * footprint irregular.
 */
export const ARCHIPELAGO: { core: Hex[]; frontier: Hex[] } = {
  core: hexes([0, 0], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]),
  frontier: hexes(
    [2, 0],
    [2, -1],
    [1, -2],
    [0, -2],
    [-1, -1],
    [-2, 1],
    [-2, 2],
    [-1, 2],
    [1, 1],
    [3, -1],
    [1, -3],
    [-2, -1],
    [-3, 2],
    [2, 1],
  ),
};

/** Corners and edges of every position, face up or face down. */
export const BOARD: HexBoard = buildHexBoard([...ARCHIPELAGO.core, ...ARCHIPELAGO.frontier]);
