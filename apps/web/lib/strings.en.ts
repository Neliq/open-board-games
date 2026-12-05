export const strings = {
  appName: 'Open Board Games',
  pitch: 'Free, open-source board games you can play together at one table, right in your browser.',
  catalogHeading: 'Games',
  play: 'Play',
  meta: {
    description: 'Open-source board games with a 3D hot-seat table.',
  },
  formatMeta: (min: number, max: number, minutes: number) =>
    `${min}–${max} players · ~${minutes} min`,
} as const;
