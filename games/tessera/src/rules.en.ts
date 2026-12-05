import type { RuleBook } from '@obg/engine';

/** Tessera rulebook (English). Pure data: the view and the diagrams live in other packages. */
export const tesseraRules: RuleBook = {
  gameId: 'tessera',
  title: 'Tessera',
  intro:
    'A game of mosaic makers for 2 to 4 players. Each workshop lays its glazed tiles across a courtyard floor, every new tile meeting the last only at a corner. Claim the most floor before the courtyard runs out of room.',
  sections: [
    {
      id: 'overview',
      title: 'Overview',
      body: [
        'Every player owns the same **21 glazed tiles** in their own colour, from a single square up to shapes of five squares. Taking turns, you lay one tile on the courtyard floor.',
        'Your tiles may meet each other **only at their corners**, never along an edge. Rivals’ tiles are no obstacle: yours may lie right against theirs. As the floor fills up, the corners you need get scarce.',
        'When nobody can lay another tile the game ends. You score **one point for every square** you laid, and the most points wins.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'corners',
          caption: 'Each player adds a T-shaped tile that touches their own colour only at a corner.',
        },
      ],
    },
    {
      id: 'components',
      title: 'Components',
      body: [
        '- **A courtyard floor** of square spaces: **14 by 14** for two players, **20 by 20** for three or four.',
        '- **21 tiles per player** in four glaze colours: terracotta, lapis, olive and saffron. Each set holds 1 tile of one square, 1 of two squares, 2 of three, 5 of four and 12 of five: **89 squares** in all.',
      ].join('\n'),
    },
    {
      id: 'setup',
      title: 'Setup',
      body: [
        '1. Each player takes the 21 tiles of one colour.',
        '2. Each player is given a **corner** of the floor. With two players, the corners face each other across the floor (top left and bottom right). With three or four, the players take the corners clockwise from the top left.',
        '3. The player in the first seat starts. Turns go clockwise.',
      ].join('\n'),
      diagrams: [
        {
          scenario: 'setup',
          caption: 'A bare floor for two players, 14 squares a side. The first player starts top left, the second bottom right.',
        },
      ],
    },
    {
      id: 'turn',
      title: 'Your turn',
      body: [
        'On your turn, lay **one tile** from your tray on the floor. You may turn it and flip it over any way you like, but it must lie fully on the floor, on empty squares, lined up with the grid.',
        '### Your first tile',
        'Your first tile must **cover your corner square**.',
        '### Every tile after that',
        [
          '- It must touch at least one of **your own** tiles **corner to corner**.',
          '- It must **not** touch any of your own tiles **along an edge**.',
          '- It may touch other players’ tiles in any way.',
        ].join('\n'),
        'Once a tile is down it stays where it is.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'first-tiles',
          caption: 'Each first tile covers its owner’s corner square.',
        },
      ],
    },
    {
      id: 'special',
      title: 'Special rules',
      body: [
        '### No room left',
        'If none of your tiles fits anywhere, you are **out**: you lay no more tiles and your turns are skipped for the rest of the game. The floor only ever fills up, so a player who is out never gets back in. The others keep playing.',
        'You may not skip a turn while some tile of yours still fits.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'blocked',
          caption: 'The second player has no room left for any tile. After the first player’s turn the second player is out, and the turn comes straight back to the first player.',
        },
      ],
    },
    {
      id: 'winning',
      title: 'Winning',
      body: [
        'The game ends when no player can lay another tile.',
        'Score **1 point for each square** of your tiles on the floor. If you laid **all 21 tiles**, add a bonus of **10 points**.',
        'The player with the most points wins. If players are tied, they **share** the win.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'end',
          caption: 'The first player lays their single square in the last free gap. Nobody can lay another tile, and the first player wins 67 to 57.',
        },
      ],
    },
  ],
};
