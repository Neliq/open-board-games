import type { CornerId, HexKey } from '@obg/components/boards/hex';
import type { Bag } from '@obg/components/resources';
import type { GameEvent, GameState, PlayerId } from '@obg/engine';
import { BOARD, RESOURCES, TILE_KINDS, YIELD, hasCharter, tileAt, type CloudwrightsG, type Resource, type TileProps } from '../src';

/** Where one harvest token rises: from a producing tile to the roller's building that collects it. */
export interface Harvest {
  hex: HexKey;
  corner: CornerId;
  resource: Resource;
  /** 1 for a camp, 2 for a village. */
  count: number;
}

/** One beat of a move's animation, planned from its events. */
export type Step =
  /** The dice tumble into the tray. */
  | { kind: 'roll'; dice: [number, number]; duration: number }
  /** Resource tokens float from the producing tiles to the roller's buildings. */
  | { kind: 'harvest'; player: PlayerId; sources: Harvest[]; duration: number }
  /** The cloud over a tile dissolves and the island rises into view. */
  | { kind: 'flip'; hex: HexKey; tile: TileProps; player: PlayerId; duration: number }
  /** A new piece drops onto its corner or edge. */
  | { kind: 'build'; piece: 'bridge' | 'camp' | 'village'; at: string; player: PlayerId; duration: number }
  /** The storm drifts from one tile (or off the map) to another. */
  | { kind: 'storm'; from: HexKey | null; to: HexKey | null; duration: number }
  /** Goods cross between two players' settlements. */
  | { kind: 'trade'; from: PlayerId; to: PlayerId; give: Resource[]; want: Resource[]; duration: number };

/** Seconds per step. */
export const DURATIONS: Record<Step['kind'], number> = { roll: 0.9, harvest: 1.0, flip: 0.85, build: 0.55, storm: 1.0, trade: 1.1 };

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** A bag spelled out one resource at a time, in resource order. */
function spell(bag: unknown): Resource[] {
  const b = (bag && typeof bag === 'object' ? bag : {}) as Bag<Resource>;
  return RESOURCES.flatMap((r) => Array.from({ length: Math.max(0, b[r] ?? 0) }, () => r));
}

/** What the roller's buildings collect from each tile on the current dice (as `production` counts it). */
function harvests(s: GameState<CloudwrightsG>, roller: PlayerId): Harvest[] {
  const faces = new Set(s.g.dice ?? []);
  const warded = hasCharter(s, roller, 'stormWard');
  return Object.entries(s.g.buildings).flatMap(([corner, b]) =>
    b.owner !== roller
      ? []
      : (BOARD.corners[corner]?.hexes ?? []).flatMap((hex) => {
          const tile = tileAt(s, hex);
          if (!tile || !faces.has(tile.face) || (s.g.storm === hex && !warded)) return [];
          return [{ hex, corner, resource: YIELD[tile.kind], count: b.kind === 'village' ? 2 : 1 }];
        }),
  );
}

/**
 * The animation of one move: its events in order, read against `before` (the view the move was
 * made from). Under reduced motion every step takes no time (it still lands its pieces). Events
 * with nothing to show make no step.
 */
export function planSteps(events: readonly GameEvent[], before: GameState<CloudwrightsG>, reduced = false): Step[] {
  const time = (k: Step['kind']) => (reduced ? 0 : DURATIONS[k]);
  let storm = before.g.storm;
  const out: Step[] = [];
  for (const e of events) {
    switch (e.type) {
      case 'Rolled': {
        const [a, b] = Array.isArray(e.dice) ? e.dice : [];
        if (typeof a === 'number' && typeof b === 'number') out.push({ kind: 'roll', dice: [a, b], duration: time('roll') });
        break;
      }
      case 'Produced': {
        const roller = before.ctx.currentPlayer;
        const gains = (e.gains ?? {}) as Record<PlayerId, Bag<Resource>>;
        const sources = spell(gains[roller]).length > 0 ? harvests(before, roller) : [];
        if (sources.length > 0) out.push({ kind: 'harvest', player: roller, sources, duration: time('harvest') });
        break;
      }
      case 'Flipped': {
        const hex = str(e.hex);
        const tile = e.tile as TileProps | undefined;
        if (hex && tile && (TILE_KINDS as readonly string[]).includes(tile.kind)) {
          out.push({ kind: 'flip', hex, tile: { kind: tile.kind, face: tile.face }, player: str(e.player) ?? '', duration: time('flip') });
        }
        break;
      }
      case 'Built': {
        const at = str(e.at);
        const piece = str(e.kind);
        if (at && (piece === 'bridge' || piece === 'camp' || piece === 'village')) {
          out.push({ kind: 'build', piece, at, player: str(e.player) ?? '', duration: time('build') });
        }
        break;
      }
      case 'StormMoved': {
        const to = str(e.hex);
        out.push({ kind: 'storm', from: storm, to, duration: time('storm') });
        storm = to;
        break;
      }
      case 'Traded': {
        const from = str(e.from);
        const to = str(e.to);
        if (from && to) out.push({ kind: 'trade', from, to, give: spell(e.give), want: spell(e.want), duration: time('trade') });
        break;
      }
      default:
        break;
    }
  }
  return out;
}
