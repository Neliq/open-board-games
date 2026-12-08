'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { actorOf, type GameEvent, type GameState } from '@obg/engine';
import { Button } from '@obg/ui/components/button';
import { PeekButton, PlayerPanel, QualityToggle, TurnBanner, WinDialog } from '@obg/ui/hud';
import { GAMES } from '../lib/game-modules';
import { roomRequest } from '../lib/online';
import { useQualitySetting } from '../lib/quality';
import type { RoomSnapshot } from '../lib/rooms';
import { strings } from '../lib/strings.en';
import { RulesButton } from './RulesButton';

type Step = { events: GameEvent[]; next: GameState<unknown> };

/**
 * A running online match, seen from this browser's seat. The server sends that seat's view after
 * every move; consecutive versions are animated in order, anything else (reconnect, restart)
 * jumps straight to the new view. Browser-only (three.js); `OnlineGame` loads it with `ssr: false`.
 */
export default function OnlineMatch(p: { snap: RoomSnapshot; view: GameState<unknown>; events: GameEvent[]; token: string }) {
  const { snap } = p;
  const mod = GAMES[snap.gameId]!;
  const { Table, Overlay, Secret, Reveal } = mod;
  const router = useRouter();
  const quality = useQualitySetting();
  const [shown, setShown] = useState({ view: p.view, queue: [] as Step[], version: snap.version });
  const [lastError, setLastError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Adjust state while rendering (React's derived-state pattern), once per new server version.
  if (snap.version !== shown.version) {
    setShown(
      snap.version === shown.version + 1 && p.events.length > 0
        ? { ...shown, queue: [...shown.queue, { events: p.events, next: p.view }], version: snap.version }
        : { view: p.view, queue: [], version: snap.version },
    );
  }

  const { view, queue } = shown;
  const pending = queue[0] ?? null;
  const over = view.ctx.gameover;
  const current = snap.seats.find((s) => s.id === view.ctx.currentPlayer);
  const seatName = (id: string) => snap.seats.find((s) => s.id === id)?.name ?? id;
  const canAct = !sending && pending === null && !over && actorOf(view.ctx) === snap.you;
  const post = (body: object) => roomRequest(`/api/rooms/${snap.code}`, { ...body, token: p.token });

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-background">
      <div className="absolute inset-0">
        <Table
          view={view}
          pending={pending}
          canAct={canAct}
          onMove={(move) => {
            setSending(true);
            post({ action: 'move', move })
              .then(() => setLastError(null), (err: Error) => setLastError(err.message))
              .finally(() => setSending(false));
          }}
          onAnimationsDone={() =>
            setShown((s) => (s.queue[0] ? { ...s, view: s.queue[0].next, queue: s.queue.slice(1) } : s))
          }
          quality={quality.tier}
          onQualityDecline={quality.demote}
        />
      </div>
      {Overlay ? (
        <Overlay view={view} seats={snap.seats} />
      ) : (
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-2">
          {!over && current && <TurnBanner name={current.name} isBot={false} />}
          <PlayerPanel seats={snap.seats} current={over ? '' : view.ctx.currentPlayer} winners={over?.winners} />
        </div>
      )}
      <div className="absolute right-3 top-[4.25rem]">
        <QualityToggle choice={quality.choice} onChange={quality.setChoice} />
      </div>
      <div className="absolute bottom-3 right-3 flex items-end gap-2">
        {/* Each player's own secret, any time: nobody else sees this screen. */}
        {Secret && !over && (
          <PeekButton renderSecret={() => <Secret view={view} player={snap.you} />} />
        )}
        <RulesButton gameId={snap.gameId} />
      </div>

      {lastError !== null && (
        <div
          role="alert"
          className="absolute left-1/2 top-3 z-40 flex max-w-md -translate-x-1/2 items-center gap-3 rounded-lg border border-destructive bg-card px-4 py-2 text-sm text-card-foreground shadow"
        >
          <span>{strings.game.moveError(lastError)}</span>
          <Button size="sm" variant="outline" onClick={() => setLastError(null)}>
            {strings.game.dismiss}
          </Button>
        </div>
      )}

      <WinDialog
        open={over !== undefined && pending === null}
        winnerNames={(over?.winners ?? []).map(seatName)}
        reveal={Reveal ? <Reveal view={view} seats={snap.seats} /> : null}
        onPlayAgain={() => post({ action: 'restart' }).catch((err: Error) => setLastError(err.message))}
        onHome={() => router.push('/')}
      />
    </div>
  );
}
