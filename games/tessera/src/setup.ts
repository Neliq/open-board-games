import { EngineError, createTable } from '@obg/engine';
import type { PlayerId, Table } from '@obg/engine';
import { SHAPE_IDS } from './shapes';
import { BOARD_SIZE, type TesseraG } from './state';

/** Corner squares in seat order: top left, then clockwise. Two players sit in opposite corners. */
export function startCorners(players: number, size: number): [number, number][] {
  const n = size - 1;
  const clockwise: [number, number][] = [[0, 0], [n, 0], [n, n], [0, n]];
  return players === 2 ? [clockwise[0]!, clockwise[2]!] : clockwise.slice(0, players);
}

export function setupTessera(a: { players: PlayerId[] }): { table: Table; g: TesseraG } {
  const size = BOARD_SIZE[a.players.length];
  if (size === undefined) throw new EngineError(`Tessera has no board for ${a.players.length} players`);
  const corners = startCorners(a.players.length, size);
  return {
    table: createTable(),
    g: {
      size,
      board: Array<PlayerId | null>(size * size).fill(null),
      hand: Object.fromEntries(a.players.map((p) => [p, [...SHAPE_IDS]])),
      start: Object.fromEntries(a.players.map((p, i) => [p, corners[i]!])),
      out: [],
    },
  };
}
