import { describe, expect, it } from 'vitest';
import { applyMove, enumerateLegal, type MoveRequest } from '@obg/engine';
import { GEMS, gemGuild, ids, type Gem, type TokenCounts } from '../../src';
import {
  IDLE,
  cardOptions,
  chooseNoble,
  discardNeed,
  isFullTake,
  noblesAfter,
  proceed,
  sceneHighlights,
  selectCard,
  toggleGem,
  toggleReturn,
  type Selection,
} from '../selection';
import { own, table, viewOf, type S } from './fixtures';

const clicks = (view: S, gems: Gem[]): Selection => gems.reduce<Selection>((sel, g) => toggleGem(view, sel, g), IDLE);
const picked = (sel: Selection) => (sel.kind === 'gems' ? sel.gems : []);
const legal = (s: S, req: MoveRequest) => applyMove(gemGuild, s, s.ctx.currentPlayer, req);
const supply = (counts: Partial<TokenCounts>) => ({ white: 4, blue: 4, green: 4, red: 4, black: 4, gold: 5, ...counts });

describe('picking gems', () => {
  const view = own(table());

  it('adds up to three different gems; a fourth colour is ignored', () => {
    expect(picked(clicks(view, ['white', 'blue', 'green']))).toEqual(['white', 'blue', 'green']);
    expect(picked(clicks(view, ['white', 'blue', 'green', 'red']))).toEqual(['white', 'blue', 'green']);
  });

  it('turns a lone gem into a pair from a pile of four, and puts the pair back on a third click', () => {
    expect(picked(clicks(view, ['red', 'red']))).toEqual(['red', 'red']);
    expect(clicks(view, ['red', 'red', 'red'])).toEqual(IDLE);
    expect(picked(clicks(view, ['red', 'red', 'blue']))).toEqual(['blue']);
  });

  it('drops a gem clicked again when it is not alone or its pile is short', () => {
    expect(picked(clicks(view, ['white', 'blue', 'white']))).toEqual(['blue']);
    const short = own(table({ supply: { red: 3 } }));
    expect(clicks(short, ['red', 'red'])).toEqual(IDLE);
  });

  it('ignores empty piles', () => {
    const empty = own(table({ supply: { blue: 0 } }));
    expect(clicks(empty, ['blue'])).toEqual(IDLE);
  });

  it('a whole take is three different gems, two alike from a pile of four, or every colour left', () => {
    expect(isFullTake(view, ['white', 'blue'])).toBe(false);
    expect(isFullTake(view, ['white', 'blue', 'green'])).toBe(true);
    expect(isFullTake(view, ['red', 'red'])).toBe(true);
    expect(isFullTake(own(table({ supply: { red: 3 } })), ['red', 'red'])).toBe(false);
    const two = own(table({ supply: { white: 0, blue: 0, green: 0 } }));
    expect(isFullTake(two, ['red'])).toBe(false);
    expect(isFullTake(two, ['red', 'black'])).toBe(true);
  });

  it.each([
    ['a full supply', {}],
    ['short piles', { red: 3, blue: 1 }],
    ['two colours left', { white: 0, blue: 0, green: 0 }],
    ['one colour left', { white: 0, blue: 0, green: 0, red: 0, black: 2 }],
  ])('offers exactly the takes the rules allow with %s', (_, counts) => {
    const view = own(table({ supply: supply(counts) }));
    const rules = new Set(
      enumerateLegal(gemGuild, view, view.ctx.currentPlayer)
        .filter((m) => m.move === 'takeGems')
        .map((m) => [...(m.payload as { gems: Gem[] }).gems].sort().join('+')),
    );
    // Every click sequence of up to three gems, kept when it ends on a whole take.
    const ours = new Set<string>();
    const walk = (sel: Selection, depth: number) => {
      if (sel.kind === 'gems' && isFullTake(view, sel.gems)) ours.add([...sel.gems].sort().join('+'));
      if (depth === 0) return;
      for (const g of GEMS) walk(toggleGem(view, sel, g), depth - 1);
    };
    walk(IDLE, 3);
    expect([...ours].sort()).toEqual([...rules].sort());
  });
});

describe('cards', () => {
  // p0 holds 2 white, 1 blue, 1 green; card:1:0 (white) costs 1 blue, 1 green, 1 red.
  const s = table({ market: { 'market:1:0': 'card:1:0', 'market:1:1': 'card:1:1' }, tokens: { p0: { white: 2, blue: 1, green: 1, red: 1 } } });

  it('offers Buy for an affordable market card and Reserve for any market card', () => {
    const view = own(s);
    expect(cardOptions(view, 'card:1:0')).toEqual({ buy: true, reserve: true });
    expect(cardOptions(view, 'card:3:0').buy).toBe(false);
    const level3 = view.table.zones[ids.slot(3, 0)]!.entities[0]!;
    expect(cardOptions(view, level3)).toEqual({ buy: false, reserve: true });
    expect(selectCard(view, level3)).toEqual({ kind: 'card', card: level3 });
  });

  it('counts gold for what the gems do not cover', () => {
    const poor = own(table({ market: { 'market:1:0': 'card:1:0' }, tokens: { p0: { blue: 1, green: 1, gold: 1 } } }));
    expect(cardOptions(poor, 'card:1:0').buy).toBe(true);
    const poorer = own(table({ market: { 'market:1:0': 'card:1:0' }, tokens: { p0: { blue: 1, green: 1 } } }));
    expect(cardOptions(poorer, 'card:1:0').buy).toBe(false);
  });

  it('reserves from a deck while it has cards, and nothing once three cards are reserved', () => {
    const view = own(s);
    expect(cardOptions(view, 'deck:2')).toEqual({ buy: false, reserve: true });
    const full = own(table({ reserve: { p0: ['card:3:0', 'card:3:1', 'card:3:2'] } }));
    expect(cardOptions(full, 'deck:2').reserve).toBe(false);
    const market = full.table.zones[ids.slot(1, 0)]!.entities[0]!;
    expect(cardOptions(full, market).reserve).toBe(false);
  });

  it('offers only Buy for your own reserved card, and nothing for a card you cannot see', () => {
    const r = table({ reserve: { p0: ['card:1:0'] }, tokens: { p0: { blue: 1, green: 1, red: 1 } } });
    expect(cardOptions(own(r), 'card:1:0')).toEqual({ buy: true, reserve: false });
    const spectator = viewOf(r, 'spectator');
    const hidden = spectator.table.zones[ids.reserve('p0')]!.entities[0]!;
    expect(cardOptions(spectator, hidden)).toEqual({ buy: false, reserve: false });
    expect(selectCard(spectator, hidden)).toEqual(IDLE);
  });
});

describe('returning tokens and choosing nobles', () => {
  it('asks for exactly the tokens past ten, then submits a payload the rules accept', () => {
    const s = table({ tokens: { p0: { white: 2, blue: 2, green: 2, red: 2, black: 1 } } });
    const view = own(s);
    const take = { move: 'takeGems' as const, gems: ['green', 'red', 'black'] as Gem[] };
    expect(discardNeed(view, take)).toBe(2);
    let step = proceed(view, take);
    expect(step.sel).toEqual({ kind: 'discard', action: take, need: 2, returned: [] });
    let sel = toggleReturn(view, step.sel, 'white');
    sel = toggleReturn(view, sel, 'white');
    // Only two white are held, and only two tokens go back.
    expect(toggleReturn(view, sel, 'white')).toEqual(sel);
    expect(toggleReturn(view, sel, 'blue')).toEqual(sel);
    expect(toggleReturn(view, toggleReturn(view, sel, 'white', true), 'blue')).toMatchObject({ returned: ['white', 'blue'] });
    step = proceed(view, take, sel.kind === 'discard' ? sel.returned : []);
    expect(step.sel).toEqual(IDLE);
    expect(step.submit).toEqual({ move: 'takeGems', payload: { gems: ['green', 'red', 'black'], discard: ['white', 'white'] } });
    expect(legal(s, step.submit!).ok).toBe(true);
  });

  it('counts the gold a reserve brings, unless none is left; a purchase never overflows', () => {
    const ten = { p0: { white: 2, blue: 2, green: 2, red: 2, black: 2 } };
    expect(discardNeed(own(table({ tokens: ten })), { move: 'reserve', card: 'deck:1' })).toBe(1);
    expect(discardNeed(own(table({ tokens: ten, supply: { gold: 0 } })), { move: 'reserve', card: 'deck:1' })).toBe(0);
    expect(discardNeed(own(table({ tokens: ten })), { move: 'buy', card: 'card:1:0' })).toBe(0);
  });

  it('a purchase meeting two nobles asks which one comes, and submits it', () => {
    // 4 white, 3 green and 4 black bonuses: one more green meets noble 0 (4 white + 4 green) and noble 2 (4 green + 4 black).
    const s = table({
      nobles: ['noble:0', 'noble:2', 'noble:7'],
      tableau: { p0: ['card:1:0', 'card:1:5', 'card:1:10', 'card:1:15', 'card:1:2', 'card:1:7', 'card:1:12', 'card:1:4', 'card:1:9', 'card:1:14', 'card:1:19'] },
      market: { 'market:1:1': 'card:1:17' },
      tokens: { p0: { red: 1, blue: 2 } },
    });
    const view = own(s);
    const buy = { move: 'buy' as const, card: 'card:1:17' };
    expect(noblesAfter(view, buy)).toEqual(['noble:0', 'noble:2']);
    expect(noblesAfter(view, { move: 'takeGems', gems: ['white'] })).toEqual([]);
    const step = proceed(view, buy);
    expect(step.sel).toEqual({ kind: 'noble', action: buy, returned: [], options: ['noble:0', 'noble:2'] });
    expect(chooseNoble(step.sel, 'noble:7')).toBeNull();
    const req = chooseNoble(step.sel, 'noble:2')!;
    expect(req).toEqual({ move: 'buy', payload: { card: 'card:1:17', noble: 'noble:2' } });
    expect(legal(s, req).ok).toBe(true);
  });

  it('a single qualifying noble needs no choice', () => {
    const s = table({
      nobles: ['noble:0', 'noble:6', 'noble:8'],
      market: { 'market:1:1': 'card:1:17' },
      tableau: { p0: ['card:1:0', 'card:1:5', 'card:1:10', 'card:1:15', 'card:1:2', 'card:1:7', 'card:1:12'] },
      tokens: { p0: { red: 1, blue: 2 } },
    });
    const step = proceed(own(s), { move: 'buy', card: 'card:1:17' });
    expect(step.submit).toEqual({ move: 'buy', payload: { card: 'card:1:17' } });
    expect(legal(s, step.submit!).ok).toBe(true);
  });
});

describe('sceneHighlights', () => {
  it('splits supply and player piles from card, noble and deck ids', () => {
    const h = sceneHighlights(['supply:red', 'tokens:gold', 'card:1:3', 'noble:2', 'deck:3', 'supply:nope']);
    expect([...h.supply]).toEqual(['red']);
    expect([...h.tokens]).toEqual(['gold']);
    expect([...h.ids]).toEqual(['card:1:3', 'noble:2', 'deck:3', 'supply:nope']);
    expect(sceneHighlights(undefined).ids.size).toBe(0);
  });
});
