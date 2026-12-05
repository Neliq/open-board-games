import type { RuleBook } from '@obg/engine';

/** Cloudwrights rulebook (English). Pure data: the view and the diagrams live in other packages. */
export const cloudwrightsRules: RuleBook = {
  gameId: 'cloudwrights',
  title: 'Cloudwrights',
  intro:
    'A game of sky builders for 2 to 4 players. Stretch rope bridges across a drifting archipelago, uncover the islands hidden in the clouds, trade with your rivals, and grow the finest cloud colony.',
  sections: [
    {
      id: 'overview',
      title: 'Overview',
      body: [
        'Islands float above the clouds. Each player leads a band of **cloudwrights** who settle them. You build **bridges** between the islands, set up **camps** on their corners and grow camps into **villages**.',
        'Every island tile shows a **die face** from 1 to 6. On your turn you roll two dice, and your camps and villages next to tiles showing those numbers produce **resources**. Only you collect on your own roll.',
        'Spend resources on buildings and on cards from the **market**. Trade with the trading post or with the other players. Many islands start hidden in the clouds: build a bridge to them to uncover them and earn gold. The first player to reach **12 points** on their own turn wins.',
      ].join('\n\n'),
    },
    {
      id: 'components',
      title: 'Components',
      body: [
        '- **21 island tiles**: 5 forests (timber), 5 fields (grain), 5 quarries (stone), 4 crystal spires (crystal) and 2 gold veins (gold). Every tile produces.',
        '- **Resources**: timber, grain, stone, crystal and **gold**. The supply never runs out. Gold is wild when you pay for a building or a card: **1 gold** pays for any 1 missing resource.',
        '- **Pieces per player**: 13 bridges, 5 camps and 4 villages. When a piece runs out you cannot build more of it.',
        '- **The storm**, a dark cloud that silences one tile.',
        '- **Two dice**.',
        '- **30 cards**: charters, events and monuments.',
        '- **The Pathfinder banner**, worth 2 points.',
      ].join('\n'),
    },
    {
      id: 'setup',
      title: 'Setup',
      body: [
        [
          '1. Lay out the **Archipelago**. Seven tiles form the face-up **core**: a centre tile and its six neighbours. The core never holds gold and shows each of the four other resources at least once. The other 14 tiles lie **face down** around it, with open sky between some of them. Each face 1 to 6 appears three or four times, and no two neighbouring core tiles share a face.',
          '2. The storm starts **off the map**.',
          '3. Shuffle the cards into a face-down deck and deal **4 cards** face up beside it. These are the **market**.',
          '4. Seat order is random. Everyone starts with no resources.',
          '5. **Opening placement.** In seat order, each player places 1 camp and 1 bridge touching it. Then in reverse order, starting with the last seat, each player places a second camp and bridge. The first seat places last and then takes the first turn.',
        ].join('\n'),
        'An opening camp must touch at least one core tile, and no camp may sit next to another building (see Building). Opening bridges never uncover tiles.',
        'Your **second** camp pays at once: take 1 resource from each face-up tile it touches.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'setup',
          caption:
            'The opening order is first, second, second, first. The second camps pay at once: the second player takes 2 timber and 1 crystal, the first player 1 grain and 1 crystal.',
        },
      ],
    },
    {
      id: 'turn',
      title: 'Your turn',
      body: [
        'Your turn has five steps, in this order.',
        [
          '1. **Roll** both dice.',
          '2. **Nudge** (if you like). Pay **1 gold** to move one die up or down by one step. A die stays between 1 and 6. You may nudge as many times as you can pay for, before production.',
          '3. **Produce.** Only you collect. Each different number on the dice counts once, even on a double. Every face-up tile with that number gives each of your camps next to it **1** of its resource and each of your villages **2**. Other players get nothing on your roll.',
          '4. **Storm.** Only if the dice show a **double** after nudging. Move the storm to a different face-up tile, or off the map. The tile under the storm produces nothing until the storm moves on. Nudging can make a double or break one.',
          '5. **Act.** Do any of these, in any order and as often as you like: build, buy cards, play **one event**, trade with the trading post, and make trade offers.',
        ].join('\n'),
        'Then end your turn. If you hold more than **10** resources, gold included, return the extra ones of your choice. Play passes clockwise.',
        '### Building',
        [
          '- **Bridge**: 1 timber and 1 stone. Build it on an empty edge touching one of your buildings or the end of one of your bridges. A bridge cannot extend past a rival’s building.',
          '- **Camp** (1 point): 2 timber and 1 grain. Build it on an empty corner touching one of your bridges and at least one face-up tile. No building may stand on a neighbouring corner.',
          '- **Village** (2 points): 2 stone, 2 grain and 1 crystal. It upgrades one of your camps, and the camp goes back to your supply.',
        ].join('\n'),
        '### Exploring',
        'When you build a bridge on an edge of a face-down tile, **flip** the tile face up and take **1 gold**. A bridge between two face-down tiles flips both. A newly flipped tile produces from the next roll on.',
        '### Trading',
        'The **trading post** takes 3 of one resource and gives you 1 of any other resource. You can get gold this way, but you cannot give gold.',
        'You may also make a **trade offer** to one player or to everyone: some of your resources for some of theirs. You must hold what you give. Each player asked answers in seat order, starting after you, and accepts or declines. A player who does not hold what you want can only decline. If anyone accepts, pick one of them to trade with, or cancel. You can make at most **3 offers** per turn. Only the player whose turn it is makes offers. In trades gold is an ordinary resource, never wild.',
        'Hands are open: everybody can see what everybody holds.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'production',
          caption:
            'The dice show 3 and 5. The camp takes 1 timber and 1 grain, the village 2 grain. The rival’s camp also touches a 3 and a 5, but it is not their roll.',
        },
        {
          scenario: 'nudge',
          caption: 'A 6 and a 4 pay only 1 stone. The player pays 1 gold to nudge the 6 down to 5, which adds 3 grain.',
        },
        {
          scenario: 'storm',
          caption: 'A double 5 pays once and calls the storm. The player sends it to the forest that feeds only the rival’s camp.',
        },
        {
          scenario: 'explore',
          caption:
            'A bridge reaches a face-down tile. It flips to a gold vein and pays 1 gold. It is the player’s third flip, so they take the Pathfinder banner.',
        },
        {
          scenario: 'trade',
          caption: 'The player offers 1 timber for 1 grain. The rival accepts, and the player picks them to trade with.',
        },
      ],
    },
    {
      id: 'special',
      title: 'Cards',
      body: [
        'The market always shows up to 4 cards. Buy one by paying its cost; gold covers missing resources as usual. A new card from the deck fills the empty slot. When the deck runs out, slots stay empty.',
        '### Charters',
        'Charters stay in front of you and give a lasting ability. You cannot hold two of the same charter. The number of copies is in brackets.',
        [
          '- **Sky Ferry** (2), 1 timber and 1 crystal: once per turn, a bridge costs only 1 timber.',
          '- **Crystal Lens** (2), 2 crystal: once per turn, one nudge step is free.',
          '- **Granary** (2), 1 grain, 1 stone and 1 crystal: you may keep 14 resources at the end of your turn.',
          '- **Trade Guild** (2), 1 grain and 2 crystal: the trading post takes 2 instead of 3.',
          '- **Storm Ward** (1), 1 stone and 1 crystal: the storm does not stop your production.',
          '- **Prospector** (2), 1 timber and 1 crystal: flipping a tile pays you 2 gold.',
          '- **Timber Mill** (1), 2 timber and 1 crystal: when your roll gives you timber, take 1 more.',
        ].join('\n'),
        '### Events',
        'Events wait in front of you until you play them, on the turn you buy them or later. You may play **one event per turn**. Then it is discarded.',
        [
          '- **Tailwind** (3), 1 grain and 1 crystal: your next 2 bridges this turn are free.',
          '- **Windfall** (3), 1 crystal: take any 2 resources, but not gold.',
          '- **Gale** (3), 1 crystal: move the storm to a different face-up tile, or off the map.',
          '- **Expedition** (2), 1 grain and 1 crystal: flip a face-down tile touching a corner of one of your bridges and take its gold. It counts as a flip.',
          '- **Levy** (2), 2 crystal: every other player who holds anything gives you 1 resource of their choice.',
        ].join('\n'),
        '### Monuments',
        'Monuments stay in front of you and are worth points.',
        [
          '- **Sky Shrine** (3), 2 crystal, 1 stone and 1 grain: 1 point.',
          '- **Great Beacon** (2), 3 crystal, 2 stone and 1 gold: 2 points.',
        ].join('\n'),
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'market',
          caption: 'A Sky Shrine costs 2 crystal, 1 stone and 1 grain. The player has only 1 crystal and pays 1 gold for the other. A new card fills the slot.',
        },
        {
          scenario: 'levy',
          caption: 'The player plays Levy. The rival chooses which resource to give and hands over 1 stone.',
        },
        {
          scenario: 'hold-limit',
          caption: 'The player holds 12 resources at the end of the turn and returns 1 timber and 1 grain to keep 10.',
        },
      ],
    },
    {
      id: 'winning',
      title: 'Winning',
      body: [
        [
          'You score points for:',
          '',
          '- each camp: **1 point**;',
          '- each village: **2 points**;',
          '- monuments, as printed;',
          '- the **Pathfinder banner**: **2 points**.',
        ].join('\n'),
        'The first player to have flipped **3** tiles takes the Pathfinder banner. Another player takes it from them by flipping **more** tiles than the holder has.',
        'You win the moment you have **12 points** during your own turn. The game ends at once.',
      ].join('\n\n'),
      diagrams: [
        {
          scenario: 'winning',
          caption: 'With 11 points, the player upgrades a camp to a village. That makes 12 points, and they win at once.',
        },
      ],
    },
  ],
};
