import type { CornerId, EdgeId, HexKey } from '@obg/components/boards/hex';
import type { Bag } from '@obg/components/resources';
import type { PlayerId } from '@obg/engine';
import type { Resource, TileKind } from './constants';

/** Props of an island tile entity (`type: 'tile'`, id `tile:<n>`). */
export interface TileProps {
  kind: TileKind;
  /** The die face that makes the tile produce. */
  face: number;
}

export interface Building {
  owner: PlayerId;
  kind: 'camp' | 'village';
}

/** The active player's posted trade offer. */
export interface OpenOffer {
  from: PlayerId;
  give: Bag<Resource>;
  want: Bag<Resource>;
  /** Addressed players, in answering order. */
  to: PlayerId[];
  accepted: PlayerId[];
}

/**
 * Game-specific state. Tiles and cards are entities in zones; resources are public counters and
 * pieces on the board live here, keyed by the board's corner and edge ids.
 */
export interface CloudwrightsG {
  hands: Record<PlayerId, Bag<Resource>>;
  buildings: Record<CornerId, Building>;
  bridges: Record<EdgeId, PlayerId>;
  /** The storm's tile; null while it is off the map. */
  storm: HexKey | null;
  /** The dice of the current turn once rolled. */
  dice: [number, number] | null;
  /** Tiles each player has flipped (for the Pathfinder banner). */
  flips: Record<PlayerId, number>;
  banner: PlayerId | null;
  offer: OpenOffer | null;
  /** Per-turn counters, reset when the turn passes. */
  turn: { offers: number; eventPlayed: boolean; ferryUsed: boolean; lensUsed: boolean; freeBridges: number };
}
