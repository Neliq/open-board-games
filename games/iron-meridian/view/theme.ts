import type { TableLighting } from '@obg/renderer';
import type { CardColor, RouteColor } from '../src';

/** Card and route colours. Engines are drawn as a rainbow in the DOM and pale brass on the board. */
export const CARD_HEX: Record<CardColor, string> = {
  purple: '#8e5bb5',
  blue: '#2f6fc4',
  orange: '#e07b28',
  yellow: '#e8c531',
  white: '#f1ede4',
  green: '#3f9a4a',
  black: '#2a2a2e',
  red: '#c8382f',
  wild: '#d8c493',
};
export const ROUTE_HEX: Record<RouteColor, string> = { ...CARD_HEX, gray: '#a29e96' };
export const WILD_CSS = 'linear-gradient(135deg, #c8382f, #e8c531 30%, #3f9a4a 55%, #2f6fc4 80%, #8e5bb5)';
/** Text that reads on a card of each colour. */
export const CARD_INK: Record<CardColor, string> = {
  purple: '#fff',
  blue: '#fff',
  orange: '#1b1206',
  yellow: '#1b1206',
  white: '#1b1206',
  green: '#fff',
  black: '#fff',
  red: '#fff',
  wild: '#fff',
};

/** Railway liveries by seat. */
export const LIVERIES = [
  { name: 'Crimson', hex: '#d1453b', deep: '#7d1f19' },
  { name: 'Cobalt', hex: '#3461c9', deep: '#1a3277' },
  { name: 'Emerald', hex: '#2e9e5b', deep: '#145532' },
  { name: 'Amber', hex: '#f0b429', deep: '#8a5f05' },
  { name: 'Plum', hex: '#7a3e9d', deep: '#3d1652' },
] as const;

/** The painted map. */
export const MAP = {
  sea: '#7fa6b5',
  seaDeep: '#5f8899',
  land: '#d9c79f',
  landEdge: '#b9a37a',
  ink: '#3b2f22',
  mountain: '#8b7a62',
  frame: '#5a3e27',
  table: '#2e231b',
  tunnelRim: '#2b2118',
  city: '#3b2f22',
};

export const BACKGROUND = '#1d1712';
export const LIGHTING: TableLighting = { key: '#fff1dc', sky: '#fff7ea', ground: '#4a3a2b' };
/** Outline of the selected route or city. */
export const SELECTED = '#ffffff';
/** Routes the player could claim right now. */
export const CLAIMABLE = '#ffe680';
