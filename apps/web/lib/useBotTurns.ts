import { useEffect } from 'react';
import { actorOf } from '@obg/engine';
import type { LocalMatch, LocalMatchState } from '@obg/client';

export const BOT_DELAY_MS = 700;

/**
 * Schedules one `runBotTurn()` at a time, `BOT_DELAY_MS` after a bot seat becomes able to move
 * (nothing animating, no hand-off, game not over). The timer is cleared on unmount and whenever
 * the state changes, so StrictMode's double effect never yields two moves. A failed bot move
 * (illegal or thrown) leaves `lastError` set, which stops scheduling until it is cleared.
 */
export function useBotTurns<G>(match: LocalMatch<G>, st: LocalMatchState<G>): void {
  const { state, pending, handoff, lastError, seats } = st;
  const current = actorOf(state.ctx);
  const botToMove =
    !state.ctx.gameover &&
    pending === null &&
    handoff === null &&
    lastError === null &&
    seats.find((s) => s.id === current)?.kind === 'bot';

  useEffect(() => {
    if (!botToMove) return;
    const timer = setTimeout(() => {
      try {
        match.runBotTurn();
      } catch (e) {
        match.store.setState({ lastError: e instanceof Error ? e.message : String(e) });
      }
    }, BOT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [botToMove, state, match]);
}
