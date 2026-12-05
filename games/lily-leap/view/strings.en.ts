import type { FrogColor } from '../src';

/** User-facing Lily Leap strings (English). */
export const strings = {
  tableLabel: 'Lily Leap table',
  colors: {
    green: 'Green',
    blue: 'Blue',
    yellow: 'Yellow',
    red: 'Red',
    purple: 'Purple',
  } satisfies Record<FrogColor, string>,
  hintTakeDie: 'Take a die from the pool.',
  hintDestination: (color: string) => `Click a glowing pad to move the ${color} frog.`,
  hintBranch: 'The paths split here. Pick a glowing branch.',
  hintBluff: (color: string) => `The ${color} frog is on the bank: ↩ moves nothing. Take the die anyway?`,
  poolLabel: 'Dice pool',
  secretLabel: 'Your secret frog',
  secretYours: 'Your frog',
  secretHidden: 'Hidden',
  revealLabel: 'Frog colors revealed',
  revealPlayer: (name: string) => name,
  confirm: 'Confirm',
  cancel: 'Cancel',
};
