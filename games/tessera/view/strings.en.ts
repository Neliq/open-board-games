import type { ShapeId } from '../src';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** User-facing Tessera strings (English). */
export const strings = {
  tableLabel: 'Tessera courtyard',
  floorLabel: 'Courtyard floor',

  // The tray under the table.
  trayLabel: 'Your tiles',
  tileNames: {
    mono: 'Single square',
    duo: 'Domino',
    'tri-i': 'Straight three',
    'tri-v': 'Bent three',
    'tet-i': 'Straight four',
    'tet-l': 'L of four',
    'tet-t': 'T of four',
    'tet-s': 'S of four',
    'tet-o': 'Square of four',
    'pen-f': 'F of five',
    'pen-i': 'Straight five',
    'pen-l': 'L of five',
    'pen-n': 'N of five',
    'pen-p': 'P of five',
    'pen-t': 'T of five',
    'pen-u': 'U of five',
    'pen-v': 'V of five',
    'pen-w': 'W of five',
    'pen-x': 'Cross of five',
    'pen-y': 'Y of five',
    'pen-z': 'Z of five',
  } satisfies Record<ShapeId, string>,
  tile: (name: string, fits: boolean) => `${name}${fits ? '' : ', no room for it'}`,
  hintPick: 'Choose a tile from your tray.',
  hintPickFirst: 'Choose a tile. Your first one must cover your corner, marked with a glowing dot.',
  hintAim: 'Move over the floor to aim, then click to lay the tile. R turns it, F flips it.',
  hintAimTouch: 'Tap the floor to aim, then tap again or press Lay to set the tile.',
  rotate: 'Turn (R)',
  rotateLabel: 'Turn the tile a quarter clockwise (R)',
  flip: 'Flip (F)',
  flipLabel: 'Flip the tile over (F)',
  place: 'Lay',
  placeLabel: 'Lay the tile here',
  cancel: 'Put back',

  // The HUD.
  playersLabel: 'Players',
  bot: 'Bot',
  winner: 'Winner',
  out: 'Out',
  points: (n: number) => plural(n, 'point', 'points'),
  tilesLeft: (n: number) => plural(n, 'tile', 'tiles') + ' left',
  glaze: (name: string) => `${name} tiles`,
  revealLabel: 'Final standings',
  squares: (n: number) => plural(n, 'square', 'squares'),
  bonus: (n: number) => `+${n} for laying every tile`,
  reason: {
    points: 'Most points wins.',
    shared: 'Tied on points: the win is shared.',
  } as Record<string, string>,
};
