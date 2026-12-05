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

/** A dim merchant's room lit by an oil lamp. */
export const BACKGROUND = '#1b130e';
export const LIGHTING: TableLighting = { key: '#ffe0b3', sky: '#fff0d6', ground: '#3b2a1c' };

export const TABLE = {
  wood: '#5b3a22',
  edge: '#3a2213',
  /** Green baize under the market and the supply. */
  felt: '#1f5843',
  feltEdge: '#16402f',
  /** The current player's leather blotter. */
  leather: '#5a2b22',
  parchment: '#f2e6cc',
  brass: '#b8862f',
};

/** Glow for selections, hovers and coached pieces. */
export const HIGHLIGHT = '#ffd54a';
/** Soft glow for cards the current player can afford. */
export const AFFORDABLE = '#8fe3a8';
