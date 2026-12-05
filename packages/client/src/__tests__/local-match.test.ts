import { createMatch, createTable, defineGame, enumerateLegal, type BotFn, type GameState } from '@obg/engine';
import { z } from 'zod';
import { chooseBotMove, lilyLeap, type LilyLeapG } from '@obg/lily-leap';
import { describe, expect, it } from 'vitest';
import type { Seat } from '@obg/engine';
import { createLocalMatch, type LocalMatch } from '../local-match';

const human = (id: string): Seat => ({ id, name: id, kind: 'human' });
const bot = (id: string): Seat => ({ id, name: id, kind: 'bot' });
const COLORS = ['green', 'blue', 'yellow', 'red', 'purple'];

function make(seats: Seat[], seed = 1, animate = true) {
  return createLocalMatch<LilyLeapG>({ def: lilyLeap, seats, seed, bot: chooseBotMove, animate });
}

function roleIdsIn(json: string): string[] {
  return COLORS.map((c) => `role:${c}`).filter((r) => json.includes(r));
}

function ownRoles(s: GameState<LilyLeapG>, p: string): string[] {
  return s.table.zones[`secret:${p}`]?.entities ?? [];
}

function legalFirst(m: LocalMatch<LilyLeapG>) {
  const { state } = m.store.getState();
  return enumerateLegal(lilyLeap, state, state.ctx.currentPlayer)[0]!;
}

function setupSolo(animate = true) {
  // 1 human + 2 bots; make sure the human is current by scanning seeds
  for (let seed = 1; seed < 50; seed++) {
    const m = make([human('p1'), bot('p2'), bot('p3')], seed, animate);
    if (m.store.getState().state.ctx.currentPlayer === 'p1') return m;
  }
  throw new Error('no seed with p1 first');
}

describe('submit / pending / finishAnimation', () => {
  it('sets pending without changing state, then commits on finishAnimation', () => {
    const m = setupSolo();
    const before = m.store.getState().state;
    const res = m.submit(legalFirst(m));
    expect(res.ok).toBe(true);
    const s = m.store.getState();
    expect(s.pending).not.toBeNull();
    expect(s.state).toBe(before);
    m.finishAnimation();
    const after = m.store.getState();
    expect(after.pending).toBeNull();
    expect(after.state).not.toBe(before);
  });

  it('commits immediately with animate:false', () => {
    const m = setupSolo(false);
    const before = m.store.getState().state;
    expect(m.submit(legalFirst(m)).ok).toBe(true);
    expect(m.store.getState().pending).toBeNull();
    expect(m.store.getState().state).not.toBe(before);
  });
});

describe('[RF1] busy rejection', () => {
  const busy = { ok: false, kind: 'illegal', error: 'busy' };

  it('rejects while pending', () => {
    const m = setupSolo();
    const req = legalFirst(m);
    m.submit(req);
    const snap = m.store.getState();
    expect(m.submit(req)).toEqual(busy);
    expect(m.store.getState().state).toBe(snap.state);
    expect(m.store.getState().pending).toBe(snap.pending);
  });

  it('rejects while handoff is set', () => {
    const m = make([human('p1'), human('p2')], 1);
    expect(m.store.getState().handoff).not.toBeNull();
    const snap = m.store.getState();
    expect(m.submit(legalFirst(m))).toEqual(busy);
    expect(m.store.getState().state).toBe(snap.state);
    expect(m.store.getState().pending).toBeNull();
  });

  it('rejects when the current seat is a bot', () => {
    let m: LocalMatch<LilyLeapG> | undefined;
    for (let seed = 1; seed < 50 && !m; seed++) {
      const c = make([human('p1'), bot('p2'), bot('p3')], seed);
      if (c.store.getState().state.ctx.currentPlayer !== 'p1') m = c;
    }
    const snap = m!.store.getState();
    expect(m!.submit(legalFirst(m!))).toEqual(busy);
    expect(m!.store.getState().state).toBe(snap.state);
    expect(m!.store.getState().pending).toBeNull();
  });

  it('rejects after game over', () => {
    const m = make([bot('a'), bot('b'), bot('c'), bot('d')], 7, false);
    for (let i = 0; i < 500 && !m.store.getState().state.ctx.gameover; i++) m.runBotTurn();
    expect(m.store.getState().state.ctx.gameover).toBeTruthy();
    const snap = m.store.getState();
    expect(m.submit({ move: 'takeDie', payload: {} })).toEqual(busy);
    expect(m.store.getState().state).toBe(snap.state);
  });

  it('illegal payload sets lastError and keeps state', () => {
    const m = setupSolo();
    const snap = m.store.getState();
    const res = m.submit({ move: 'takeDie', payload: { nope: true } });
    expect(res.ok).toBe(false);
    expect(m.store.getState().lastError).toBeTruthy();
    expect(m.store.getState().state).toBe(snap.state);
    expect(m.store.getState().pending).toBeNull();
  });
});

describe('[RF2] redacted views', () => {
  it('shows only the active seat role after hand-off, nothing before', () => {
    const m = make([human('p1'), human('p2'), human('p3')], 3);
    const st = m.store.getState();
    const active = st.state.ctx.currentPlayer;
    expect(st.handoff).toBe(active);
    expect(st.viewer).toBe('spectator');
    expect(roleIdsIn(JSON.stringify(m.view()))).toEqual([]);

    m.confirmHandoff();
    expect(m.store.getState().viewer).toBe(active);
    expect(m.store.getState().handoff).toBeNull();
    const full = m.store.getState().state;
    const mine = ownRoles(full, active);
    const others = ['p1', 'p2', 'p3']
      .filter((p) => p !== active)
      .flatMap((p) => ownRoles(full, p));
    expect(mine.length).toBeGreaterThan(0);
    const json = JSON.stringify(m.view());
    for (const r of mine) expect(json).toContain(r);
    for (const r of others) expect(json).not.toContain(r);
  });

  it('viewFor returns a per-player redacted view', () => {
    const m = make([human('p1'), human('p2')], 2);
    const full = m.store.getState().state;
    const json = JSON.stringify(m.viewFor('p2'));
    for (const r of ownRoles(full, 'p2')) expect(json).toContain(r);
    for (const r of ownRoles(full, 'p1')) expect(json).not.toContain(r);
  });
});

describe('[RF3] hand-off and bots', () => {
  it('all-bot game finishes, never hands off, and reveals all roles at the end', () => {
    const m = make([bot('a'), bot('b'), bot('c'), bot('d')], 7);
    let i = 0;
    for (; i < 500 && !m.store.getState().state.ctx.gameover; i++) {
      expect(m.store.getState().handoff).toBeNull();
      m.runBotTurn();
      m.finishAnimation();
      expect(m.store.getState().handoff).toBeNull();
    }
    const st = m.store.getState();
    expect(st.state.ctx.gameover).toBeTruthy();
    expect(st.viewer).toBe('spectator');
    expect(roleIdsIn(JSON.stringify(m.view())).length).toBe(5);
    expect(m.canAct()).toBe(false);
    expect(m.runBotTurn()).toBeNull();
  });

  it('1 human + 2 bots never triggers a hand-off', () => {
    const m = make([human('p1'), bot('p2'), bot('p3')], 5);
    let handoffs = 0;
    for (let i = 0; i < 2000 && !m.store.getState().state.ctx.gameover; i++) {
      if (m.store.getState().handoff) handoffs++;
      if (m.canAct()) {
        const { state } = m.store.getState();
        const req = enumerateLegal(lilyLeap, state, state.ctx.currentPlayer)[0]!;
        expect(m.submit(req).ok).toBe(true);
      } else if (!m.runBotTurn()) break;
      m.finishAnimation();
    }
    expect(m.store.getState().state.ctx.gameover).toBeTruthy();
    expect(handoffs).toBe(0);
  });

  it('2 humans: hand-off is set exactly when the human to move changes', () => {
    const m = make([human('p1'), human('p2')], 4);
    let last: string | null = null;
    for (let i = 0; i < 2000 && !m.store.getState().state.ctx.gameover; i++) {
      const st = m.store.getState();
      const cur = st.state.ctx.currentPlayer;
      expect(st.handoff).toBe(cur !== last ? cur : null);
      if (st.handoff) m.confirmHandoff();
      last = cur;
      expect(m.canAct()).toBe(true);
      const req = enumerateLegal(lilyLeap, m.store.getState().state, cur)[0]!;
      expect(m.submit(req).ok).toBe(true);
      m.finishAnimation();
    }
    expect(m.store.getState().state.ctx.gameover).toBeTruthy();
    expect(m.store.getState().viewer).toBe('spectator');
  });
});

describe('determinism and restart', () => {
  const run = (seed: number) => {
    const m = make([bot('a'), bot('b'), bot('c')], seed, false);
    for (let i = 0; i < 500 && !m.store.getState().state.ctx.gameover; i++) m.runBotTurn();
    return m;
  };

  it('same seed gives identical final states', () => {
    expect(run(11).store.getState().state).toEqual(run(11).store.getState().state);
  });

  it('restart re-seeds the match and clears pending/errors', () => {
    const m = run(11);
    m.restart(12);
    const st = m.store.getState();
    expect(st.pending).toBeNull();
    expect(st.lastError).toBeNull();
    expect(st.state.ctx.gameover).toBeUndefined();
    expect(st.state).toEqual(make([bot('a'), bot('b'), bot('c')], 12, false).store.getState().state);
  });
});

describe('initial / reset', () => {
  const fixed = (sunk: string[]): GameState<LilyLeapG> => {
    const base = createMatch(lilyLeap, { players: ['p1', 'p2'], seed: 3 });
    return { ...base, g: { landings: {}, sunk } };
  };
  const mk = (initial: GameState<LilyLeapG>, animate = true) =>
    createLocalMatch<LilyLeapG>({
      def: lilyLeap,
      seats: [human('p1'), human('p2')],
      seed: 3,
      animate,
      initial,
    });

  it('[initial] starts from the given state', () => {
    const m = mk(fixed(['y3', 'u1']));
    expect(m.view().g.sunk).toEqual(['y3', 'u1']);
  });

  it('reset() after two moves restores the initial table, pending null, lastError null', () => {
    const initial = fixed(['y3']);
    const m = mk(initial, false);
    m.confirmHandoff();
    expect(m.submit(legalFirst(m)).ok).toBe(true);
    m.confirmHandoff();
    expect(m.submit(legalFirst(m)).ok).toBe(true);
    expect(m.store.getState().state.table).not.toEqual(initial.table);
    m.reset();
    const st = m.store.getState();
    expect(st.state).toEqual(initial);
    expect(st.pending).toBeNull();
    expect(st.lastError).toBeNull();
  });

  it('[RF2] reset() while pending drops the pending batch', () => {
    const initial = fixed([]);
    const m = mk(initial);
    m.confirmHandoff();
    expect(m.submit(legalFirst(m)).ok).toBe(true);
    expect(m.store.getState().pending).not.toBeNull();
    m.reset();
    m.finishAnimation();
    expect(m.store.getState().pending).toBeNull();
    expect(m.store.getState().state).toEqual(initial);
  });

  it('reset() without initial returns to the seeded match', () => {
    const m = make([human('p1'), human('p2')], 5, false);
    const start = m.store.getState().state;
    m.confirmHandoff();
    m.submit(legalFirst(m));
    m.reset();
    expect(m.store.getState().state).toEqual(start);
  });
});

describe('maps', () => {
  it('starts on the chosen map and keeps it across restart and reset', () => {
    // The client only forwards the id; boards are the game's concern, so setup always builds the default one.
    const mapped = {
      ...lilyLeap,
      maps: [
        { id: 'pond', name: 'Pond' },
        { id: 'alt', name: 'Alt' },
      ],
      setup: (a: Parameters<typeof lilyLeap.setup>[0]) => lilyLeap.setup({ ...a, map: undefined }),
    };
    const m = createLocalMatch<LilyLeapG>({ def: mapped, seats: [human('p1'), human('p2')], seed: 1, map: 'alt' });
    expect(m.store.getState().state.ctx.map).toBe('alt');
    m.restart(7);
    expect(m.store.getState().state.ctx.map).toBe('alt');
    m.reset();
    expect(m.store.getState().state.ctx.map).toBe('alt');
  });
});

interface AG {
  replies: string[];
}
const askEmpty = z.object({});
const askGame = defineGame<AG, { ask: { to: string[] }; reply: object }>({
  id: 'ask-test',
  players: { min: 2, max: 3 },
  phases: { main: { moves: ['ask'] } },
  turnOrder: { first: (p) => p[0]!, next: (ctx) => ctx.players[(ctx.players.indexOf(ctx.currentPlayer) + 1) % ctx.players.length]! },
  setup: () => ({ table: createTable(), g: { replies: [] } }),
  moves: {
    ask: {
      payload: z.object({ to: z.array(z.string()) }),
      enumerate: () => [],
      apply: (_d, api) => api.awaitAnswers(api.payload.to, ['reply']),
    },
    reply: {
      payload: askEmpty,
      enumerate: () => [{}],
      apply: (d, api) => {
        d.g.replies.push(api.player);
      },
    },
  },
});
const askBot: BotFn<AG> = () => ({ move: 'reply', payload: {} });

describe('awaiting answers', () => {
  const mk = (seats: Seat[], handoff?: boolean) =>
    createLocalMatch<AG>({ def: askGame, seats, seed: 1, bot: askBot, animate: false, handoff });

  it('submit acts as the awaited human', () => {
    const m = mk([human('a'), human('b')], false);
    expect(m.submit({ move: 'ask', payload: { to: ['b'] } }).ok).toBe(true);
    expect(m.canAct()).toBe(true);
    expect(m.submit({ move: 'reply', payload: {} }).ok).toBe(true);
    expect(m.store.getState().state.g.replies).toEqual(['b']);
  });
  it('runBotTurn answers for an awaited bot', () => {
    const m = mk([human('a'), bot('b')]);
    m.submit({ move: 'ask', payload: { to: ['b'] } });
    expect(m.canAct()).toBe(false);
    expect(m.runBotTurn()?.ok).toBe(true);
    expect(m.store.getState().state.g.replies).toEqual(['b']);
  });
  it('handoff:false never sets handoff and views as the actor', () => {
    const m = mk([human('a'), human('b')], false);
    expect(m.store.getState()).toMatchObject({ handoff: null, viewer: 'a' });
    m.submit({ move: 'ask', payload: { to: ['b'] } });
    expect(m.store.getState()).toMatchObject({ handoff: null, viewer: 'b' });
    m.submit({ move: 'reply', payload: {} });
    expect(m.store.getState()).toMatchObject({ handoff: null, viewer: 'a' });
  });
});
