import type { RuleBook } from '@obg/engine';

/** Gem Guild rulebook (English). Pure data: the view and the diagrams live in other packages. */
export const gemGuildRules: RuleBook = {
  gameId: 'gem-guild',
  title: 'Gem Guild',
  intro:
    'A game of gem prospectors on a far-off mining world, for 2 to 4 players. Gather gems, buy mines, cargo ships and outposts, win the favour of noble patrons, and lead the most prestigious guild on the planet.',
  sections: [
    {
      id: 'overview',
      title: 'Overview',
      body: [
        'Each player leads a guild of gem prospectors. On your turn you either collect **gem tokens** or spend them on **cards**: mines, cargo ships and outposts.',
        'Every card you buy gives you a **bonus**: a permanent gem of its colour that pays part of the price of every card you buy later. Many cards also give **prestige**. Bonuses build up quickly, so the cards that look expensive at the start soon become cheap.',
        'Gather enough bonuses of the right colours and a **noble** pays your guild a visit, bringing more prestige. When a guild reaches **15 prestige** the round is played out, and the most prestigious guild wins.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'take-three',
          caption: 'A first turn: the player takes a white, a blue and a green gem from the supply.',
        },
      ],
    },
    {
      id: 'components',
      title: 'Components',
      body: [
        '- **Gem tokens** in five colours: white, blue, green, red and black.',
        '- **5 gold tokens**. Gold is wild: it pays for a gem of any colour.',
        '- **90 cards** in three levels: 40 of level 1, 30 of level 2 and 20 of level 3. Each card shows its price in gems, the colour of its bonus and its prestige, if any. Higher levels cost more and give more prestige.',
        '- **10 noble tiles**, each worth 3 prestige. A noble asks for bonuses: 4 each of two colours, or 3 each of three colours.',
      ].join('\n'),
    },
    {
      id: 'setup',
      title: 'Setup',
      body: [
        '1. Make one pile of gem tokens per colour: **4** of each colour with 2 players, **5** with 3 players and **7** with 4 players. Put the 5 gold tokens next to them. Together this is the **supply**.',
        '2. Shuffle each level into its own face-down deck and deal **4 cards** of each level face up beside its deck. These twelve cards are the **market**.',
        '3. Reveal **one noble more than there are players**. The other nobles leave the game unseen.',
        '4. The player in the first seat starts. Turns then go clockwise.',
      ].join('\n'),
      diagrams: [
        {
          scenario: 'setup',
          caption: 'Ready for two players: 4 gems of each colour, 5 gold, twelve cards in the market and three nobles.',
        },
      ],
    },
    {
      id: 'turn',
      title: 'Your turn',
      body: [
        'On your turn you do **exactly one** of these actions:',
        [
          '1. **Take three gems** of three different colours. If fewer than three colours are left in the supply, take one gem of each colour that is left.',
          '2. **Take two gems of the same colour.** You may only do this if that pile holds **at least 4** gems before you take.',
          '3. **Reserve a card.** Take a face-up card from the market, or the top card of any deck without showing it, and keep it in your hand. Then take **1 gold** if any is left. You may hold at most **3** reserved cards. Only you can see them, and you cannot give them back: the only way out is to buy them.',
          '4. **Buy a card**, either from the market or from your reserved cards. Pay its price minus your bonuses (see below), put the card face up in front of you and return the tokens you paid to the supply.',
        ].join('\n'),
        'Whenever a card leaves the market, the top card of its deck takes its place. Once a deck runs out, the empty places stay empty.',
        'If you cannot do any of the four actions, you pass.',
        '### Paying for a card',
        'Each bonus of a colour takes one gem of that colour off every price. Pay what is left with gems of the right colours. Gold covers any gem you are missing, one gold per gem. A card can become completely free once you have enough bonuses.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'take-two',
          caption: 'The red pile holds 4 gems, so the player may take two red. The blue pile holds only 3.',
        },
        {
          scenario: 'reserve',
          caption:
            'The first player reserves a face-up card and takes a gold, and a new card fills its place. The second player reserves the top card of the level 3 deck unseen.',
        },
        {
          scenario: 'buy',
          caption:
            'Two blue bonuses and one green bonus take three gems off the price. The player pays a blue, a green and a black gem, and a gold for the second black.',
        },
      ],
    },
    {
      id: 'special',
      title: 'Special rules',
      body: [
        '### Ten tokens at most',
        'At the end of your turn you may hold at most **10 tokens**, gold included. If you have more, return tokens of your choice to the supply until you have exactly 10. You may return tokens you have just taken.',
        '### Nobles',
        'At the end of your turn, look at the face-up nobles. If your bonuses meet everything a noble asks for, that noble **visits** you: take the tile, worth **3 prestige**. Only bonuses count, never tokens.',
        'Only one noble can visit you per turn. If you qualify for several, choose one. The others stay face up and may visit you on a later turn, unless another player earns them first.',
        '### Gold',
        'Gold can only be won by reserving a card. Once all 5 gold tokens are taken you can still reserve, you just get no gold until some comes back.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'token-limit',
          caption: 'Holding 9 tokens, the player takes three more and returns two white gems, ending the turn with exactly 10.',
        },
        {
          scenario: 'noble',
          caption: 'With four white bonuses, buying a fourth green card meets this noble’s wish for 4 white and 4 green, and the noble visits.',
        },
      ],
    },
    {
      id: 'winning',
      title: 'Winning',
      body: [
        'Your prestige is the prestige on your bought cards plus 3 for every noble that visited you.',
        'When a player ends a turn with **15 prestige or more**, the **last round** begins. Play continues until the player in the last seat has had a turn, so everybody plays the same number of turns. Then the game ends.',
        [
          'The player with the most prestige wins.',
          '',
          '- If players are tied, the one who bought the **fewest cards** wins.',
          '- If they are still tied, they **share** the win.',
        ].join('\n'),
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'last-round',
          caption:
            'The first player reaches 15 prestige and the last round begins. The second player still takes a final turn, then the game ends and 15 prestige beats 10.',
        },
      ],
    },
  ],
};
