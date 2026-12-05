import type { TableLighting } from '@obg/renderer';

/** Glaze colours by seat: terracotta, lapis, olive, saffron. */
export const GLAZES = [
  { name: 'Terracotta', hex: '#c4552d', deep: '#8e3519' },
  { name: 'Lapis', hex: '#2f5fa8', deep: '#1c3c72' },
  { name: 'Olive', hex: '#6f8c2c', deep: '#46591a' },
  { name: 'Saffron', hex: '#e2a524', deep: '#a8730f' },
] as const;

/** The courtyard: pale travertine squares in darker grout, a warm evening light. */
export const STONE = {
  square: '#d8ccb4',
  /** How far each square's tone may drift, so the floor reads as stone, not plastic. */
  drift: 0.06,
  grout: '#8d7f68',
  border: '#b3a487',
  paving: '#5d5143',
};

export const BACKGROUND = '#221c17';
export const LIGHTING: TableLighting = { key: '#fff0d8', sky: '#fff6e8', ground: '#4b3d2d' };

/** The ghost of a tile that may not go where it hovers. */
export const BLOCKED = '#d23a3a';
/** Dots marking where the current player may start a tile. */
export const OPENING = '#fff4c2';
