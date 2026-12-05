'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useStore } from 'zustand';
import { redactForViewer, type GameState, type PlayerId, type Seat } from '@obg/engine';
import { createTutorialRunner } from '@obg/tutorial';
import { CoachBubble, useUiHighlight } from '@obg/tutorial/view';
import { Button } from '@obg/ui/components/button';
import { QualityToggle } from '@obg/ui/hud';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@obg/ui/components/card';
import { Markdown } from '@obg/ui/markdown';
import { GAMES } from '../lib/game-modules';
import { canPeek } from '../lib/peek';
import { markTutorialDone } from '../lib/progress';
import { useQualitySetting } from '../lib/quality';
import { strings } from '../lib/strings.en';
import { useOpponentTurns } from '../lib/useOpponentTurns';
import { RulesButton } from './RulesButton';

const UI_PREFIX = 'ui:';

/**
 * The guided tutorial: the real 3D table, driven by the tutorial runner, with a coach bubble.
 * Browser-only (it imports the three.js game views); `LearnGame` loads it with `ssr: false`.
 */
export default function Tutorial(p: { gameId: string }) {
  const mod = GAMES[p.gameId]!;
  const tutorial = mod.tutorial!;
  const { Table, Overlay } = mod;
  const [runner] = useState(() => createTutorialRunner({ def: mod.def, tutorial }));
  const tut = useStore(runner.store);
  const st = useStore(runner.match.store);
  useOpponentTurns(runner, tut, st.pending !== null);
  const quality = useQualitySetting();

  const step = runner.step();
  const done = tut.phase === 'done';
  // Skipping also ends in `done`; only a finished game counts as completing the tutorial.
  const won = st.state.ctx.gameover !== undefined;
  useEffect(() => {
    if (done && won) markTutorialDone(p.gameId);
  }, [done, won, p.gameId]);

  // Same secrecy path as `Match`: the table sees the viewer's redacted view, and so does the
  // pending batch (the learner's colour is only ever on screen when they are the viewer).
  const view = runner.match.view();
  const { pending, viewer } = st;
  const pendingView = useMemo(() => {
    if (!pending) return null;
    const redact = (s: GameState<unknown>, v: PlayerId | 'spectator') =>
      mod.def.playerView ? mod.def.playerView(s, v) : redactForViewer(s, v);
    return { events: pending.events, next: redact(pending.next, viewer) };
  }, [pending, viewer, mod.def]);

  const ids = step?.highlight;
  const tableHighlight = useMemo(() => (ids ?? []).filter((i) => !i.startsWith(UI_PREFIX)), [ids]);
  useUiHighlight(done ? undefined : ids);

  const seats = useMemo<Seat[]>(() => {
    let n = 0;
    return st.seats.map((s) => ({ ...s, name: s.id === tutorial.learner ? strings.tutorial.you : strings.tutorial.opponent(++n) }));
  }, [st.seats, tutorial.learner]);

  // The end card is modal: move focus into it (the table behind it is inert).
  const primaryLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (done) primaryLink.current?.focus();
  }, [done]);

  const endTitle = won ? tutorial.finish.title : strings.tutorial.skippedTitle;
  const endBody = won ? tutorial.finish.body : strings.tutorial.skippedBody;

  // Passing the run this table was rendered for lets the runner drop a stale callback.
  const runAtRender = tut.run;

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-background">
      <div className="absolute inset-0" inert={done}>
        <Table
          key={tut.run}
          view={view}
          pending={pendingView}
          canAct={runner.canAct()}
          onMove={runner.submit}
          onAnimationsDone={() => runner.onAnimationsDone(runAtRender)}
          {...(step?.camera ? { focus: step.camera } : {})}
          highlight={tableHighlight}
          quality={quality.tier}
          onQualityDecline={quality.demote}
        />
      </div>
      <div inert={done}>
        {Overlay && (
          <Overlay
            view={view}
            seats={seats}
            {...(canPeek(seats, viewer, view.ctx.currentPlayer) ? { peekFor: runner.match.viewFor } : {})}
          />
        )}
        <div className="absolute right-3 top-[4.25rem]">
          <QualityToggle choice={quality.choice} onChange={quality.setChoice} />
        </div>
        {step && !done && (
          // Phones: under the HUD. From sm up: bottom-right, clear of the dock, the tray, the selection
          // hint and Peek at 768×1024 and 1280×800; on desktop low enough to keep the Lotus end visible.
          <div
            data-testid="coach-dock"
            className="absolute left-3 right-3 top-[8.5rem] z-10 flex sm:bottom-28 sm:left-auto sm:top-auto sm:w-[18rem] lg:bottom-6 lg:w-[22rem]"
          >
            <CoachBubble
              step={step}
              index={tut.stepIndex}
              total={tutorial.steps.length}
              phase={tut.phase}
              hint={tut.hint}
              onNext={runner.next}
              onSkip={runner.skip}
              onRestart={runner.restart}
              extra={<RulesButton gameId={p.gameId} />}
            />
          </div>
        )}
      </div>

      {done && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/70 p-4">
          <Card role="dialog" aria-modal="true" aria-label={endTitle} className="w-full max-w-md">
            <CardHeader>
              <CardTitle className="text-2xl">{endTitle}</CardTitle>
              <CardDescription className="sr-only">{tutorial.title}</CardDescription>
            </CardHeader>
            <CardContent>
              <Markdown className="text-sm">{endBody}</Markdown>
            </CardContent>
            <CardFooter className="flex flex-wrap gap-2">
              <Button asChild>
                <Link ref={primaryLink} href={`/play/local/${p.gameId}`}>{strings.tutorial.playRealGame}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/">{strings.tutorial.home}</Link>
              </Button>
            </CardFooter>
          </Card>
        </div>
      )}
    </div>
  );
}
