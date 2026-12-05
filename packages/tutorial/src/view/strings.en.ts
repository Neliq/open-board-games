/** Generic tutorial UI strings (English); game copy lives with each game. */
export const strings = {
  next: 'Next',
  skip: 'Skip tutorial',
  restart: 'Restart',
  stepLabel: (index: number, total: number) => `Step ${index} of ${total}`,
  coachLabel: 'Tutorial coach',
} as const;
