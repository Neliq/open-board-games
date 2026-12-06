import { StrictMode, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useStore } from 'zustand';
import { createLocalMatch, type BotFn, type Seat } from '@obg/client';
import { createTable, defineGame } from '@obg/engine';
import { z } from 'zod';
import { chooseBotMove, lilyLeap, type LilyLeapG } from '@obg/lily-leap';
import { BOT_DELAY_MS, useBotTurns } from '../useBotTurns';

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;
const seats = (kinds: Seat['kind'][]): Seat[] => kinds.map((kind, i) => ({ id: `p${i + 1}`, name: `S${i + 1}`, kind }));

function setup(kinds: Seat['kind'][], bot: BotFn<LilyLeapG>) {
  const match = createLocalMatch({ def: lilyLeap, seats: seats(kinds), seed: 7, bot, animate: false });
  const hook = renderHook(
    () => {
      const st = useStore(match.store);
      useBotTurns(match, st);
      return st;
    },
    { wrapper: strict },
  );
  return { match, hook };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('useBotTurns', () => {
  it('makes exactly one bot move per delay, even in StrictMode', () => {
    const bot = vi.fn(chooseBotMove);
    const { match } = setup(['bot', 'bot'], bot);
    const turn0 = match.store.getState().state.ctx.turn;
    act(() => vi.advanceTimersByTime(BOT_DELAY_MS - 1));
    expect(bot).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(bot).toHaveBeenCalledTimes(1);
    expect(match.store.getState().state.ctx.turn).toBe(turn0 + 1);
    act(() => vi.advanceTimersByTime(BOT_DELAY_MS));
    expect(bot).toHaveBeenCalledTimes(2);
  });

  it('does not move for a human seat', () => {
    const bot = vi.fn(chooseBotMove);
    setup(['human', 'bot'], bot);
    act(() => vi.advanceTimersByTime(BOT_DELAY_MS * 5));
    expect(bot).not.toHaveBeenCalled();
  });

  it('stops (and reports) after an illegal bot move instead of retrying forever', () => {
    const bot = vi.fn<BotFn<LilyLeapG>>(() => ({ move: 'nope', payload: null }));
    const { match } = setup(['bot', 'bot'], bot);
    act(() => vi.advanceTimersByTime(BOT_DELAY_MS * 10));
    expect(bot).toHaveBeenCalledTimes(1);
    expect(match.store.getState().lastError).toBeTruthy();
  });

  it('turns a throwing bot into lastError', () => {
    const bot = vi.fn<BotFn<LilyLeapG>>(() => {
      throw new Error('boom');
    });
    const { match } = setup(['bot', 'bot'], bot);
    act(() => vi.advanceTimersByTime(BOT_DELAY_MS * 3));
    expect(bot).toHaveBeenCalledTimes(1);
    expect(match.store.getState().lastError).toBe('boom');
  });

  it('clears its timer on unmount', () => {
    const bot = vi.fn(chooseBotMove);
    const { hook } = setup(['bot', 'bot'], bot);
    hook.unmount();
    act(() => vi.advanceTimersByTime(BOT_DELAY_MS * 3));
    expect(bot).not.toHaveBeenCalled();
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

describe('useBotTurns awaiting', () => {
  it('schedules when the awaited seat is a bot even if the current seat is human', () => {
    const match = createLocalMatch({ def: askGame, seats: seats(['human', 'bot']), seed: 1, bot: askBot, animate: false, handoff: false });
    renderHook(
      () => {
        const st = useStore(match.store);
        useBotTurns(match, st);
        return st;
      },
      { wrapper: strict },
    );
    act(() => vi.advanceTimersByTime(BOT_DELAY_MS * 3));
    expect(match.store.getState().state.g.replies).toEqual([]);
    act(() => {
      match.submit({ move: 'ask', payload: { to: ['p2'] } });
    });
    expect(match.store.getState().state.ctx.currentPlayer).toBe('p1');
    act(() => vi.advanceTimersByTime(BOT_DELAY_MS));
    expect(match.store.getState().state.g.replies).toEqual(['p2']);
  });
});
