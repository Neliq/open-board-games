import type { TableLighting } from '@obg/renderer';
import type { Gem, Level, Token } from '../src';

/** Gem colours: chip faces, card bands, cost pips and HUD swatches. */
export const TOKEN_HEX: Record<Token, string> = {
  white: '#e8ecf1',
  blue: '#2f6bd1',
  green: '#23955a',
  red: '#cf3434',
  black: '#2c2931',
  gold: '#e0ac34',
};
export const GEM_HEX: Record<Gem, string> = TOKEN_HEX;

/** Pile outlines on the leather: the gem colours, with onyx lightened so it shows on the dark hide. */
export const MARK_HEX: Record<Gem, string> = { ...GEM_HEX, black: '#a39cad' };

/** Ink that stays readable on each token colour (numerals, emblems). */
export const INK: Record<Token, string> = {
  white: '#2c2931',
  blue: '#ffffff',
  green: '#ffffff',
  red: '#ffffff',
  black: '#f4ead2',
  gold: '#3a2810',
};

/** Card back colours per level: green for the first, amber for the second, indigo for the third. */
export const LEVEL_BACK: Record<Level, { base: string; deep: string; accent: string }> = {
  1: { base: '#2f6a4f', deep: '#1d4433', accent: '#d9b86a' },
  2: { base: '#94621f', deep: '#5e3c12', accent: '#f2d58c' },
  3: { base: '#303d7d', deep: '#1c2452', accent: '#e8c874' },
};

/** A grey stone quarry on a mining world, under a black starry sky. */
export const BACKGROUND = '#06070f';
export const LIGHTING: TableLighting = { key: '#ffe4c8', sky: '#c8d2ff', ground: '#2f2d2b' };

export const TABLE = {
  /** The steel sorting plate under the market and the supply. */
  felt: '#646a73',
  /** Recessed slot outlines in the steel. */
  feltEdge: '#24282e',
  /** The current player's timber loading deck. */
  leather: '#7d5634',
  /** Card and noble faces: brushed aluminium. */
  parchment: '#c9cdd2',
  brass: '#b8862f',
};

/** The planet: quarry floor, terrace tops, cut walls, far hills and dark ore seams. */
export const PLANET = {
  floor: '#7c7a77',
  terrace: '#8f8d89',
  terraceAlt: '#868480',
  wall: '#5b5957',
  hill: '#6e6d71',
  seam: '#403f45',
};

/** Glow for selections, hovers and coached pieces. */
export const HIGHLIGHT = '#ffd54a';
/** Soft glow for cards the current player can afford. */
export const AFFORDABLE = '#8fe3a8';
