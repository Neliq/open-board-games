import type { RuleBook } from '@obg/engine';

/** Lily Leap rulebook (English). Pure data: the view and the diagrams live in other packages. */
export const lilyLeapRules: RuleBook = {
  gameId: 'lily-leap',
  title: 'Lily Leap',
  intro:
    'A frog race across a river of lily pads for 2 to 5 players. Nobody knows whose frog is whose, so watch closely, bluff a little, and be the first to reach the Golden Lotus.',
  sections: [
    {
      id: 'overview',
      title: 'Overview',
      body: [
        'Five frogs start on the river bank and race along a winding river of lily pads. The first frog to reach the **Golden Lotus** ends the game.',
        'Here is the twist: each player is secretly given one frog color, and a die can only move the frog of its own color. So on your turn you might be pushing a rival’s frog forward, or helping your own while pretending you are not. Every move gives something away, so choose carefully.',
        'Frogs that hop onto the same pad pile up, and a frog at the bottom of a pile carries everyone sitting on top of it. Some pads are cracked and will not last. Read on to find out how it all works.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'first-hop',
          caption: 'The blue die shows 1, so the blue frog hops from the bank onto the first pad.',
        },
      ],
    },
    {
      id: 'components',
      title: 'Components',
      body: [
        '- **5 frogs** in five colors: green, blue, yellow, red and purple.',
        '- **5 dice**, one for each frog color. Every die has the same six faces: 1, 1, 2, 2, 3 and ↩ (the back face).',
        '- **The pool**, where the dice that can still be taken this round wait.',
        '- **The river**, a trail of hex-shaped lily pads that runs from the bank to the Golden Lotus. Twice the river splits into two channels, and each time the channels join up again.',
        '- **The bank**, where every frog starts. Frogs on the bank stand side by side and never stack.',
        '- **Cracked pads**, which are marked on the board and can sink.',
        '- **The Golden Lotus**, at the far end of the river. This is the finish.',
        '- **Your secret frog color**, which only you can see.',
      ].join('\n'),
    },
    {
      id: 'setup',
      title: 'Setup',
      body: [
        '1. Put all 5 frogs on the bank, side by side.',
        '2. Each player is secretly given one frog color. Keep it to yourself. If fewer than 5 people are playing, the leftover frogs belong to nobody, but they still race. That is what makes bluffing possible.',
        '3. Roll all 5 dice into the shared pool.',
        '4. Pick the first player at random. Turns then go clockwise.',
      ].join('\n'),
      diagrams: [
        {
          scenario: 'setup',
          caption: 'Ready to play: five frogs on the bank and five rolled dice in the pool.',
        },
      ],
    },
    {
      id: 'turn',
      title: 'Your turn',
      body: [
        '1. **Take any one die** from the pool. Move the frog of that die’s color forward by the number shown. It does not have to be your own frog.',
        '2. **Stacking.** The frog you move carries every frog sitting on top of it. Frogs underneath it stay behind. The whole moving group lands **on top** of whatever is already on the pad it reaches.',
        '3. **Leaving the bank.** A frog that leaves the bank always hops alone, because frogs on the bank never carry each other.',
        '4. **Counting steps.** Each pad is one step. Sunk pads (see Special rules) are open water and do not count as a step.',
        '5. **Running low on dice.** When only 2 dice remain in the pool at the start of a turn, all 5 dice are rolled again into the pool.',
        'Then it is the next player’s turn.',
      ].join('\n'),
      diagrams: [
        {
          scenario: 'carry-stack',
          caption:
            'Red takes a 2 from the first pad. Blue, sitting on top of red, rides along. Yellow, underneath, stays behind, and the pair lands on top of green.',
        },
      ],
    },
    {
      id: 'special',
      title: 'Special rules',
      body: [
        '### Forks',
        'Whenever the river splits in two, the player moving forward chooses which channel to take. When the channels join up again, a frog moving backward with ↩ chooses which channel to slide back into.',
        '### The back face (↩)',
        'A ↩ moves the frog one pad back toward the bank, carrying any frogs on top of it. From the first pad, ↩ sends the frog and its riders all the way back to the bank, where they stop being a stack.',
        'A frog that is already on the bank can still be moved with a ↩ die, but nothing happens. Taking the die anyway is a perfectly legal bluff.',
        '### Cracked pads',
        'A cracked pad sinks the **second time** a frog group ends its move on it. Every time a move ends there counts, including a move backward with ↩. Hopping over a cracked pad without stopping does not count.',
        'When a pad sinks, everything standing on it is **washed back** one pad. The frogs keep their order and land on top of whatever is already there. Being washed back does not count as a landing, and a washed-back stack skips over any pads that have already sunk.',
        'A sunk pad turns into open water. Frogs pass right over it, and it does not count as a step.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'fork',
          caption: 'Green stands on the fork and takes a 2. It chooses the upper channel.',
        },
        {
          scenario: 'back-die',
          caption:
            'Blue takes the ↩ die from the first pad. Blue and the yellow frog riding on it both return to the bank, standing side by side again.',
        },
        {
          scenario: 'crack-sink',
          caption:
            'The cracked pad has been landed on once already. Green’s hop makes it the second landing, so the pad sinks and both frogs are washed back to the pad before it, in the same order.',
        },
      ],
    },
    {
      id: 'winning',
      title: 'Winning',
      body: [
        'The game ends the moment any frog reaches the Golden Lotus. A move stops at the Lotus even if it has steps left over.',
        '**The frog whose die was just played wins**, even if it carried other frogs in with it. So the player who secretly has that color wins.',
        'If that frog belongs to nobody, the owned frog **closest to the Lotus** wins. Distance means the fewest steps left to go, and sunk pads do not count as steps. A frog carried into the Lotus counts as being on it.',
        [
          'If frogs are tied for closest:',
          '',
          '- On the same pad, the frog **higher in the stack** wins.',
          '- On different pads, those players have a **shared** win.',
          '- If they are all still on the bank, it is a **shared** win too.',
        ].join('\n'),
        'Once the game is over, every secret color is revealed.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'reach-lotus',
          caption: 'Green is one pad from the finish and takes a 1 to land on the Lotus. The frog whose die was played wins.',
        },
      ],
    },
  ],
};
