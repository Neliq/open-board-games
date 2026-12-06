import type { PlayerId } from '@obg/engine';
import type { TableLighting } from '@obg/renderer';
import type { Resource, TileKind } from '../src';

/** A clear afternoon high above the clouds: the page colour behind the sky dome. */
export const BACKGROUND = '#9cc8ef';
/** The sky dome, from far below (looking down past the islands) up to overhead; also the haze colour. */
export const SKY = { deep: '#6fa7de', below: '#a3cdf2', horizon: '#fde6cf', low: '#bcdcf7', zenith: '#5b8ed6' };
export const LIGHTING: TableLighting = { key: '#fff1d8', sky: '#dcefff', ground: '#8ea6c4' };

/** Ground colours per island kind: the grass or bare top, and the band under it. */
export const TILE_HEX: Record<TileKind, { top: string; edge: string }> = {
  forest: { top: '#5d9a45', edge: '#4a7d37' },
  fields: { top: '#a9bf55', edge: '#879a40' },
  quarry: { top: '#a9a291', edge: '#8a8475' },
  crystal: { top: '#9093b9', edge: '#74779d' },
  gold: { top: '#c8a65b', edge: '#a3854a' },
};
/** A face-down island under its cloud: grey-green, nothing to read. */
export const UNKNOWN_TOP = { top: '#8fa58c', edge: '#738a72' };

/** The rocky underside, top to tip. */
export const ROCK = { soil: '#7b5a3e', rock: '#71675e', deep: '#4f4954' };
/** Dressing: trees, wheat, stone, crystal and gold. */
export const PROP_HEX = {
  trunk: '#6e4a2f',
  pine: ['#2f6b3a', '#3b7c42', '#468a4a'],
  bush: '#4f8f44',
  wheat: ['#efc54e', '#e2b23f', '#f6d76e'],
  hay: '#dcb757',
  stone: ['#c9c3b5', '#b3ad9f', '#d8d2c4'],
  rock: ['#8d8a84', '#7a7771', '#9c9891'],
  crystal: ['#5fe0f5', '#b48cff', '#73f0dc'],
  gold: '#f2c23b',
  water: '#8fd3f0',
  foam: '#f4fbff',
} as const;

/** The standing stone that carries each island's die face. */
export const STONE_HEX = { face: '#ddd3bf', side: '#9d937f', pip: '#36303c' };

export const CLOUD_HEX = '#ffffff';
export const STORM_HEX = { cloud: '#747c91', belly: '#4d5468', rain: '#d2e2f6' };

/** Resource colours: HUD swatches and the tokens that float over the table. */
export const RESOURCE_HEX: Record<Resource, string> = {
  timber: '#9a6232',
  grain: '#e9d27c',
  stone: '#a3a7ae',
  crystal: '#7fd8ea',
  gold: '#f2a516',
};

export const WOOD = { plank: '#b98a55', post: '#6e4a2f', deck: '#9c7146' };

/** Seat colours, in seat order: tents, roofs, bridge ropes and the HUD swatch. */
export const SEAT_COLORS = [
  { name: 'Red', hex: '#d6463a', deep: '#952c23' },
  { name: 'Blue', hex: '#3767d6', deep: '#22448f' },
  { name: 'Orange', hex: '#f08c1c', deep: '#a65e0c' },
  { name: 'Purple', hex: '#8c50cf', deep: '#5b2f8f' },
] as const;

export type SeatColor = (typeof SEAT_COLORS)[number];

/** A player's colour, by their seat. */
export function seatColor(players: readonly PlayerId[], p: PlayerId): SeatColor {
  const i = players.indexOf(p);
  return SEAT_COLORS[(i < 0 ? 0 : i) % SEAT_COLORS.length]!;
}

/** Glow for clickable spots and coached pieces. */
export const HIGHLIGHT = '#ffd54a';
