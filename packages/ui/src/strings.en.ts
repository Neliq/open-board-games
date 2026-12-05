/** Generic (game-agnostic) user-facing HUD strings (English). */
export const strings = {
  passTo: (name: string) => `Pass to ${name}`,
  handOffHint: 'Hand the device over, then continue when you are ready.',
  continue: 'Continue',
  holdToPeek: 'Hold to peek',
  bot: 'Bot',
  winner: 'Winner',
  turnOf: (name: string) => `${name}'s turn`,
  players: 'Players',
  gameOver: 'Game over',
  winnersLine: (names: string[]) => `${names.length === 1 ? 'Winner' : 'Winners'}: ${names.join(', ')}`,
  playAgain: 'Play again',
  home: 'Home',
};
