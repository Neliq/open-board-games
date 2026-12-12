import type { RuleBook } from '@obg/engine';

/** Iron Meridian rulebook (English). Pure data: the view and the diagrams live in other packages. */
export const ironMeridianRules: RuleBook = {
  gameId: 'iron-meridian',
  title: 'Iron Meridian',
  intro:
    'A railway game for 2 to 5 players across the realm of Meridia. Collect train cards, claim routes between cities, dig through the mountains and sail the straits, and join the cities on your secret tickets before your trains run out.',
  sections: [
    {
      id: 'overview',
      title: 'Overview',
      body: [
        'Each player runs a railway company with **45 trains** and **3 stations**. On your turn you collect **train cards**, spend them to **claim a route** between two neighbouring cities, take new **tickets**, or build a **station**.',
        'You score as you go: every route you claim is worth points, and longer routes are worth far more. At the end, each **ticket** whose two cities your trains join earns its value, but every ticket you failed costs you just as much. The **longest continuous line** earns a bonus, and so does every station you never built.',
      ].join('\n\n'),
      diagrams: [{ scenario: 'claim', caption: 'Two routes claimed: a green route paid with green cards and an engine, and a gray route paid with three yellow cards.' }],
    },
    {
      id: 'components',
      title: 'Components',
      body: [
        '- **The map of Meridia**: 35 cities joined by routes of 2 to 8 spaces. Most routes have a colour; **gray** routes take any colour. Some are **tunnels** (dark rims) and some are **ferries** (engine marks on their spaces).',
        '- **110 train cards**: 12 in each of eight colours (purple, blue, orange, yellow, white, green, black and red) and **14 engines**. An engine is wild: it stands in for any colour.',
        '- **46 tickets**: 6 long ones and 40 regular ones. A ticket names two cities and is worth the fewest trains that join them.',
        '- For each player: **45 trains** and **3 stations**.',
      ].join('\n'),
    },
    {
      id: 'setup',
      title: 'Setup',
      body: [
        '1. Shuffle the train cards. Deal **4** to each player and turn **5** face up beside the deck: this is the **market**.',
        '2. Shuffle the long tickets and deal **one** to each player; the rest leave the game unseen. Shuffle the regular tickets and deal **three** to each player; the rest form the ticket pile.',
        '3. In seat order, each player looks at their four tickets and keeps **at least two**. The others leave the game unseen. Kept tickets stay secret until the end.',
        '4. The first seat then takes the first turn, and play goes clockwise.',
      ].join('\n'),
      diagrams: [{ scenario: 'setup', caption: 'Ready for two players: four cards in hand, five in the market, four tickets to choose from.' }],
    },
    {
      id: 'turn',
      title: 'Your turn',
      body: [
        'On your turn you do **exactly one** of these four things:',
        [
          '1. **Draw train cards.** Take two cards, each either from the market or blind from the top of the deck. A face-up card taken is replaced at once. A **face-up engine** counts as both cards: if you take one, it is your only card this turn, and you may never take one as your second card. An engine drawn blind is just one card.',
          '2. **Claim a route.** Play as many cards as the route has spaces, all of its colour (any one colour for a gray route); engines may fill in. Place your trains on it and score at once. You may claim any free route on the map.',
          '3. **Draw tickets.** Take the top three tickets and keep **at least one**. The others go under the pile.',
          '4. **Build a station** in any city without one. The first costs **1** card, the second **2** of one colour, the third **3** of one colour.',
        ].join('\n'),
        '**Route points:** a route of 2 trains scores **2**, of 3 scores **4**, of 4 scores **7**, of 6 scores **15** and of 8 scores **21**.',
        'If three engines are ever face up in the market at once, all five cards go to the discard pile and five new ones are turned up. When the deck runs out, the discard pile is shuffled into a new deck.',
      ].join('\n\n'),
      diagrams: [
        { scenario: 'draw-cards', caption: 'The player takes the face-up red card, a new card fills its place, then a second card comes blind from the deck.' },
        { scenario: 'tickets', caption: 'The player draws three tickets, keeps one and puts the other two under the pile.' },
      ],
    },
    {
      id: 'special',
      title: 'Special rules',
      body: [
        '### Double routes',
        'Some cities are joined by two parallel tracks. One player may never own both. With **2 or 3 players** only one of the two tracks is used: once either is claimed, the other is closed.',
        '### Ferries',
        'Ferries cross the water and are always gray. Each engine mark on a ferry must be paid with an **engine**; the rest of the route is paid in any one colour as usual.',
        '### Tunnels',
        'When you claim a tunnel, play its cards, then turn over the top **3 cards** of the deck. For each one that matches the colour you played, or is an engine, you must pay **one more card** of that colour (or an engine). If you paid only with engines, only engines turned over count. If you cannot or will not pay, take your cards back: your turn is over. The turned-over cards are discarded.',
        '### Stations',
        'A station lets you use **one** route of another player into or out of its city, for your tickets only. If one station helps several tickets, it must use the same route for all of them. The best choice is made for you at the end. Each station you never build is worth **4 points**.',
      ].join('\n\n'),
      diagrams: [
        { scenario: 'ferry', caption: 'This ferry has two engine marks: the player pays two engines and two blue cards.' },
        { scenario: 'tunnel', caption: 'Two red cards on a tunnel; the deck turns up a red and an engine, so the player pays two more: a red and an engine.' },
        { scenario: 'station', caption: 'A second station costs two cards of one colour.' },
      ],
    },
    {
      id: 'winning',
      title: 'Winning',
      body: [
        'When a player ends a turn with **2 trains or fewer**, every player, that one included, takes **one last turn**. Then the game ends.',
        [
          'Add to the route points:',
          '',
          '- the value of every **ticket** your trains (with your stations) join, minus the value of every ticket they do not;',
          '- **10 points** for the **longest continuous line** of trains: routes may not be counted twice, but cities may be passed through again. Tied players all get the bonus;',
          '- **4 points** for every station you did not build.',
        ].join('\n'),
        'The most points wins. Ties go to the player who completed the most tickets, then to the one who built the fewest stations, then to the holder of the longest line; otherwise the win is shared.',
      ].join('\n\n'),
      diagrams: [{ scenario: 'last-round', caption: 'Down to 2 trains, the first player starts the last round; both play once more and the game is scored.' }],
    },
  ],
};
