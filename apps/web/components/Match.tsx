'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useStore } from 'zustand';
import { createLocalMatch, type Seat } from '@obg/client';
import { redactForViewer, type GameState, type PlayerId } from '@obg/engine';
import { Button } from '@obg/ui/components/button';
import { HandOffScreen, PeekButton, PlayerPanel, QualityToggle, TurnBanner, WinDialog } from '@obg/ui/hud';
import { GAMES } from '../lib/game-modules';
import { canPeek } from '../lib/peek';
import { useQualitySetting } from '../lib/quality';
import { randomSeed } from '../lib/seats';
import { strings } from '../lib/strings.en';
import { useBotTurns } from '../lib/useBotTurns';
import { RulesButton } from './RulesButton';

/**
 * A running hot-seat match: 3D table, HUD, hand-off, bots and the win dialog. Browser-only
 * (it imports the three.js game views); `LocalGame` loads it with `ssr: false`.
 */
export default function Match(p: { gameId: string; seats: Seat[]; seed: number; map?: string }) {
  const mod = GAMES[p.gameId]!;
  const { Table, Overlay, Secret, Reveal } = mod;
  const router = useRouter();
  const [match] = useState(() =>
    createLocalMatch({ def: mod.def, seats: p.seats, seed: p.seed, map: p.map, bot: mod.bot, handoff: mod.handoff !== false }),
  );
  const st = useStore(match.store);
  useBotTurns(match, st);
  const quality = useQualitySetting();

  // Re-derived on every render (cheap); the table keys its effects on values, not identity.
  const view = match.view();
  // The pending batch reaches the table redacted for the same viewer; memoized so its identity
  // still marks "one batch".
  const { pending, viewer } = st;
  const pendingView = useMemo(() => {
    if (!pending) return null;
    const redact = (s: GameState<unknown>, v: PlayerId | 'spectator') =>
      mod.def.playerView ? mod.def.playerView(s, v) : redactForViewer(s, v);
    return { events: pending.events, next: redact(pending.next, viewer) };
  }, [pending, viewer, mod.def]);

  const seatName = (id: PlayerId) => st.seats.find((s) => s.id === id)?.name ?? id;
  const current = st.seats.find((s) => s.id === view.ctx.currentPlayer);
  const over = view.ctx.gameover;
  const botFailed = st.lastError !== null && current?.kind === 'bot';
  const handoff = st.handoff;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-background">
      {/* Behind a hand-off the table is a spectator view and must not take focus or input. */}
      <div className="absolute inset-0" inert={handoff !== null}>
        <Table
          view={view}
          pending={pendingView}
          canAct={match.canAct()}
          onMove={match.submit}
          onAnimationsDone={match.finishAnimation}
          quality={quality.tier}
          onQualityDecline={quality.demote}
        />
      </div>
      <div inert={handoff !== null}>
        {Overlay ? (
          // Peek rules live in `canPeek` (the hand-off screen has its own Peek).
          <Overlay
            view={view}
            seats={st.seats}
            {...(canPeek(st.seats, viewer, view.ctx.currentPlayer) ? { peekFor: match.viewFor } : {})}
          />
        ) : (
          <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-2">
            {!over && current && <TurnBanner name={current.name} isBot={current.kind === 'bot'} />}
            <PlayerPanel seats={st.seats} current={over ? '' : view.ctx.currentPlayer} winners={over?.winners} />
          </div>
        )}
        <div className="absolute right-3 top-[4.25rem]">
          <QualityToggle choice={quality.choice} onChange={quality.setChoice} />
        </div>
        <div className="absolute bottom-3 right-3">
          <RulesButton gameId={p.gameId} />
        </div>
      </div>

      {st.lastError !== null && (
        <div
          role="alert"
          className="absolute left-1/2 top-3 z-40 flex max-w-md -translate-x-1/2 items-center gap-3 rounded-lg border border-destructive bg-card px-4 py-2 text-sm text-card-foreground shadow"
        >
          <span>
            {botFailed && current
              ? strings.game.botError(current.name, st.lastError)
              : strings.game.moveError(st.lastError)}
          </span>
          <Button size="sm" variant="outline" onClick={() => match.store.setState({ lastError: null })}>
            {botFailed ? strings.game.retry : strings.game.dismiss}
          </Button>
        </div>
      )}

      {handoff !== null && (
        <HandOffScreen
          name={seatName(handoff)}
          onContinue={match.confirmHandoff}
          peek={
            Secret ? (
              <PeekButton renderSecret={() => <Secret view={match.viewFor(handoff)} player={handoff} />} />
            ) : undefined
          }
        />
      )}

      <WinDialog
        open={over !== undefined && pending === null}
        winnerNames={(over?.winners ?? []).map(seatName)}
        reveal={Reveal ? <Reveal view={view} seats={st.seats} /> : null}
        onPlayAgain={() => match.restart(randomSeed())}
        onHome={() => router.push('/')}
      />
    </div>
  );
}
