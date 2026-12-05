import type { Scenario, Tutorial } from '@obg/engine';
import { arrange, SCENARIO_PLAYERS } from './scenarios';
import type { LilyLeapG } from './state';

/*
 * Lily Leap tutorial (English). Pure data, replayed by the real engine.
 *
 * The learner is p0 and secretly owns green; the scripted opponent p1 secretly owns red.
 * Eleven moves are played in total (six by the learner, five by the opponent). Every time two dice
 * are left in the pool all five are rolled again, which happens after moves 3, 6 and 9, so
 * `forcedRolls` holds three batches of five values (green, blue, yellow, red, purple). A forced
 * value is a face index into [1, 1, 2, 2, 3, ↩]: 0 = 1, 2 = 2, 4 = 3, 5 = ↩.
 *
 *  #  who      move                                   die
 *  1  learner  blue   bank → a1 (lands on yellow)     blue 1       step first-move
 *  2  opponent purple bank → a1, a2 (cracked, 1st)    purple 2
 *  3  learner  yellow a1 → a2, a3, carrying blue      yellow 2     step carry      -> reroll A
 *  4  opponent red    bank → a1                       red 1
 *  5  learner  green  c2 → u1, u2, d1 (fork)          green 3      step fork
 *  6  opponent blue   a3 → x1                         blue 1                       -> reroll B
 *  7  learner  red    a1 → a2 (2nd landing: sinks)    red 1        step sink
 *  8  opponent blue   x1 → x2                         blue 1
 *  9  learner  purple a1 → bank, carrying red         purple ↩     step back       -> reroll C
 * 10  opponent blue   x2 → x3                         blue 1
 * 11  learner  green  d1 → d2, d3, lotus              green 3      step lotus (wins)
 */
const scenario: Scenario<LilyLeapG> = {
  id: 'lily-leap-tutorial',
  players: [...SCENARIO_PLAYERS],
  seed: 1,
  setup: (draft) =>
    arrange(draft, {
      roles: { p0: 'green', p1: 'red' },
      current: 'p0',
      stacks: { a1: ['yellow'], c2: ['green'] },
      dice: { green: 1, blue: 1, yellow: 2, red: 3, purple: 2 },
    }),
  forcedRolls: [
    // reroll A (after move 3)
    4, 0, 2, 0, 0,
    // reroll B (after move 6)
    2, 0, 4, 0, 5,
    // reroll C (after move 9)
    4, 0, 0, 0, 0,
  ],
};

const take = (color: string, path: string[]) => ({ move: 'takeDie', payload: { color, path } });
const opp = (color: string, path: string[]) => ({ player: 'p1', ...take(color, path) });

export const lilyLeapTutorial: Tutorial<LilyLeapG> = {
  gameId: 'lily-leap',
  title: 'Learn Lily Leap',
  learner: 'p0',
  scenario,
  steps: [
    {
      id: 'secret',
      coach: [
        'Welcome to the river! Five frogs are racing for the **Golden Lotus** at the far end.',
        'Every player is secretly given one frog colour. Yours is **green**. Use the **Peek** button whenever you want to check your colour again. No one else can see it.',
        'This practice table has your green frog already part-way down the river, so the lesson stays short.',
      ].join('\n\n'),
      highlight: ['ui:peek'],
      continue: 'click',
    },
    {
      id: 'pool',
      coach: [
        'Here are the five dice, one for each frog colour. This is the **pool**.',
        'A die only moves the frog of **its own colour**. On your turn you take **one** die from the pool and hop that frog forward by the number it shows. Any die will do, even one for a frog that is not yours. That is how you help your own frog without giving it away.',
        'Each die has the faces 1, 1, 2, 2, 3 and ↩ (back).',
      ].join('\n\n'),
      highlight: ['die:green', 'die:blue', 'die:yellow', 'die:red', 'die:purple'],
      continue: 'click',
    },
    {
      id: 'first-move',
      coach: [
        'Let us take a turn. The **blue die shows 1**, so the blue frog hops one pad forward, from the bank onto the first pad.',
        'Pick up the blue die and hop the blue frog onto the highlighted pad. It lands on top of the yellow frog that is already waiting there.',
      ].join('\n\n'),
      highlight: ['die:blue', 'frog:blue', 'pad:a1'],
      expect: take('blue', ['a1']),
      hint: 'Take the highlighted **blue** die and hop the blue frog onto the first pad.',
      opponentMoves: [opp('purple', ['a1', 'a2'])],
    },
    {
      id: 'carry',
      coach: [
        'Frogs on the same pad pile up, and a frog carries everyone sitting **on top** of it. Blue is on top of yellow now.',
        'The **yellow die shows 2**. Use it to hop yellow two pads forward and watch blue ride along. The middle pad is cracked, but you only fly over it, so it does not count as a landing.',
        'After this turn only two dice will be left in the pool. Whenever that happens, all five dice are rolled again.',
      ].join('\n\n'),
      highlight: ['die:yellow', 'frog:yellow', 'frog:blue', 'pad:a3'],
      expect: take('yellow', ['a2', 'a3']),
      hint: 'Take the highlighted **yellow** die and hop yellow two pads to the pad marked for you. Blue rides along.',
      opponentMoves: [opp('red', ['a1'])],
    },
    {
      id: 'fork',
      coach: [
        'The dice were rolled again, so there is a fresh set to pick from. Now it is time for your own frog.',
        'Green sits at a **fork**: the river splits into an upper and a lower channel, and when you move you choose which one to take. Both channels meet again further down.',
        'The **green die shows 3**. Hop green along the **upper** channel. That route ends on the shared pad where the channels meet.',
      ].join('\n\n'),
      highlight: ['die:green', 'frog:green', 'pad:u1', 'pad:d1'],
      expect: take('green', ['u1', 'u2', 'd1']),
      hint: 'Take the highlighted **green** die, then follow the **upper** channel all the way to the pad where the channels meet.',
      opponentMoves: [opp('blue', ['x1'])],
    },
    {
      id: 'sink',
      coach: [
        'Some pads are **cracked**. The first frog to land on one is safe, but the **second landing** makes it sink. Everyone standing on it is washed back one pad, and the sunk pad is gone for the rest of the game.',
        'The lowest cracked pad already has a frog on it from earlier, and the **red die shows 1**. Hop the red frog onto that pad and watch what happens.',
      ].join('\n\n'),
      highlight: ['die:red', 'frog:red', 'pad:a2'],
      expect: take('red', ['a2']),
      hint: 'Take the highlighted **red** die and hop onto the cracked pad. A second landing will sink it.',
      opponentMoves: [opp('blue', ['x2'])],
    },
    {
      id: 'back',
      coach: [
        'The ↩ face sends a frog **one pad back** instead of forward. From the first pad it hops all the way back to the bank.',
        'The **purple die shows ↩**, and the purple frog is the one underneath on the first pad. Use it to send purple back to the bank, with red riding along on top.',
        'Moving a frog backwards can be a clever way to spoil a rival, or to hide which frog is really yours.',
      ].join('\n\n'),
      highlight: ['die:purple', 'frog:purple', 'pad:a1', 'bank'],
      expect: take('purple', ['bank']),
      hint: 'Take the highlighted **purple** die, the one showing ↩, and hop purple back to the bank.',
      opponentMoves: [opp('blue', ['x3'])],
    },
    {
      id: 'lotus',
      coach: [
        'The dice were rolled again, and the **green die shows 3**. Green is exactly three pads from the **Golden Lotus**.',
        'The game ends the moment any frog reaches the Lotus. The winner is the owner of the frog whose die was played, even if it carried others in. If that frog has no owner, the owned frog closest to the Lotus wins. Green is **yours**, so take the green die and make the final leap.',
      ].join('\n\n'),
      highlight: ['die:green', 'frog:green', 'pad:lotus'],
      expect: take('green', ['d2', 'd3', 'lotus']),
      hint: 'Take the highlighted **green** die and leap three pads to the Golden Lotus.',
    },
  ],
  finish: {
    title: 'You won!',
    body: [
      'Green was your frog all along, and it reached the Lotus first.',
      'In a real game nobody knows which frog is yours, so hide it well and guess your rivals. Good luck on the river!',
    ].join('\n\n'),
  },
};
