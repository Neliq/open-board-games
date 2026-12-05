import { describe, expect, it } from 'vitest';
import { createScenarioMatch, runScript, type GameEvent } from '@obg/engine';
import { ids } from '../constants';
import { gemGuild } from '../definition';
import { marketCards, prestigeOf, tokenCount } from '../queries';
import { arrange, gemGuildScenarios, type GemGuildScenarioId } from '../scenarios';
import type { GemGuildG } from '../state';

const run = (id: GemGuildScenarioId) => runScript(gemGuild, gemGuildScenarios[id]);
const evts = (id: GemGuildScenarioId): GameEvent[] => run(id).flatMap((s) => s.events);
const final = (id: GemGuildScenarioId) => run(id).at(-1)!.state;
const start = (id: GemGuildScenarioId) => createScenarioMatch(gemGuild, gemGuildScenarios[id]);

describe('gem guild scenarios', () => {
  it('every scenario builds and its whole script is legal', () => {
    for (const id of Object.keys(gemGuildScenarios) as GemGuildScenarioId[]) expect(() => run(id), id).not.toThrow();
  });

  it('use the scenario players and at most 3 moves', () => {
    for (const [id, sc] of Object.entries(gemGuildScenarios)) {
      expect(sc.players).toEqual(['p0', 'p1']);
      expect(sc.script?.length ?? 0).toBeLessThanOrEqual(3);
      if (id !== 'setup') expect(sc.script?.length ?? 0, id).toBeGreaterThanOrEqual(1);
    }
  });

  it('setup is a fresh two-player table', () => {
    expect(run('setup')).toEqual([]);
    const s = start('setup');
    expect(s.g.supply).toEqual({ white: 4, blue: 4, green: 4, red: 4, black: 4, gold: 5 });
    expect(s.table.zones[ids.NOBLES]!.entities).toHaveLength(3);
  });

  it('take-three takes a white, a blue and a green gem', () => {
    expect(evts('take-three')[0]).toEqual({ type: 'GemsTaken', player: 'p0', gems: ['white', 'blue', 'green'] });
  });

  it('take-two takes two red while the blue pile holds only 3', () => {
    expect(start('take-two').g.supply).toMatchObject({ red: 4, blue: 3 });
    expect(evts('take-two')[0]).toEqual({ type: 'GemsTaken', player: 'p0', gems: ['red', 'red'] });
  });

  it('reserve takes a face-up card with a gold, deals a new one, then reserves blind', () => {
    const e = evts('reserve');
    expect(e.filter((x) => x.type === 'CardReserved')).toEqual([
      { type: 'CardReserved', player: 'p0', level: 2, card: 'card:2:25', gold: true },
      { type: 'CardReserved', player: 'p1', level: 3, card: null, gold: true },
    ]);
    expect(e).toContainEqual(expect.objectContaining({ type: 'CardDealt', level: 2, slot: 1 }));
  });

  it('buy pays with bonuses, gems and a gold', () => {
    expect(evts('buy')[0]).toEqual({
      type: 'CardBought',
      player: 'p0',
      card: 'card:2:0',
      paid: { blue: 1, green: 1, black: 1, gold: 1 },
    });
  });

  it('token-limit returns two white gems down to exactly 10', () => {
    expect(evts('token-limit')).toContainEqual({ type: 'TokensReturned', player: 'p0', tokens: ['white', 'white'] });
    expect(tokenCount(final('token-limit'), 'p0')).toBe(10);
  });

  it('noble brings noble 0 to p0', () => {
    expect(evts('noble')).toContainEqual({ type: 'NobleVisited', player: 'p0', noble: 'noble:0' });
    expect(prestigeOf(final('noble'), 'p0')).toBe(3);
  });

  it('last-round starts the last round, p1 still plays, and p0 wins', () => {
    const [p0, p1] = run('last-round');
    expect(p0!.events).toContainEqual({ type: 'LastRound', player: 'p0' });
    expect(p0!.state.ctx.gameover).toBeUndefined();
    expect(p1!.events).toContainEqual({ type: 'GameWon', winners: ['p0'], reason: 'points' });
    expect([prestigeOf(p1!.state, 'p0'), prestigeOf(p1!.state, 'p1')]).toEqual([15, 10]);
  });
});

describe('arrange', () => {
  const build = (a: Parameters<typeof arrange>[1]) =>
    createScenarioMatch<GemGuildG>(gemGuild, { id: 't', players: ['p0', 'p1', 'p2'], seed: 3, setup: (d) => arrange(d, a) });

  it('places cards and nobles, and refills the market from the decks', () => {
    const fresh = build({});
    const taken = marketCards(fresh, 1)[0]!;
    const s = build({
      tableau: { p0: [taken] },
      reserve: { p1: ['card:3:4'] },
      market: { 'market:2:3': 'card:2:29' },
      nobles: ['noble:9', 'noble:2'],
      visited: { p2: ['noble:5'] },
      current: 'p2',
      lastRound: true,
    });
    expect(s.table.zones[ids.tableau('p0')]!.entities).toEqual([taken]);
    expect(s.table.zones[ids.reserve('p1')]!.entities).toEqual(['card:3:4']);
    expect(marketCards(s, 1).every((c) => c !== null && c !== taken)).toBe(true);
    expect(marketCards(s, 2)[3]).toBe('card:2:29');
    expect(s.table.zones[ids.deck(2)]!.entities[0]).toBe(marketCards(fresh, 2)[3]);
    expect(s.table.zones[ids.NOBLES]!.entities).toEqual(['noble:9', 'noble:2']);
    expect(s.table.zones[ids.noblesOf('p2')]!.entities).toEqual(['noble:5']);
    expect(s.ctx.currentPlayer).toBe('p2');
    expect(s.g.lastRound).toBe(true);
  });

  it('takes the players’ tokens out of the starting supply, then applies supply overrides', () => {
    const s = build({ tokens: { p0: { white: 2, gold: 1 }, p2: { white: 1 } }, supply: { red: 1 } });
    expect(s.g.tokens.p0).toEqual({ white: 2, blue: 0, green: 0, red: 0, black: 0, gold: 1 });
    expect(s.g.tokens.p1).toEqual({ white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 });
    expect(s.g.supply).toEqual({ white: 2, blue: 5, green: 5, red: 1, black: 5, gold: 4 });
    expect(() => build({ current: 'p9' })).toThrow(/Unknown player/);
  });
});
