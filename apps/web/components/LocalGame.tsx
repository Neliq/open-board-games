'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { Seat } from '@obg/client';
import type { GameManifest } from '@obg/engine';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@obg/ui/components/card';
import { strings } from '../lib/strings.en';
import { RulesButton } from './RulesButton';
import { CreateRoom } from './CreateRoom';
import { SeatSetup } from './SeatSetup';

// The table (three.js / R3F) only ever runs in the browser.
const Match = dynamic(() => import('./Match'), {
  ssr: false,
  loading: () => (
    <p role="status" className="flex h-dvh items-center justify-center text-muted-foreground">
      {strings.game.loading}
    </p>
  ),
});

type Phase = { kind: 'setup' } | { kind: 'playing'; seats: Seat[]; map?: string };

/** Hot-seat flow for one game: seat setup, then the match. */
export function LocalGame(p: { manifest: GameManifest; seed: number }) {
  const { manifest } = p;
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });

  if (phase.kind === 'playing') {
    return (
      <Match gameId={manifest.id} seats={phase.seats} seed={p.seed} map={phase.map} />
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-6 px-6 py-12">
      <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
        {strings.backHome}
      </Link>
      <Card style={{ borderTopColor: manifest.accent, borderTopWidth: 4 }}>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <CardTitle className="text-2xl">{strings.setup.title(manifest.name)}</CardTitle>
            <CardDescription>{manifest.tagline}</CardDescription>
          </div>
          <RulesButton gameId={manifest.id} />
        </CardHeader>
        <CardContent>
          <SeatSetup
            players={manifest.players}
            maps={manifest.maps}
            onStart={(seats, map) => setPhase({ kind: 'playing', seats, map })}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{strings.online.heading}</CardTitle>
        </CardHeader>
        <CardContent>
          <CreateRoom gameId={manifest.id} />
        </CardContent>
      </Card>
    </main>
  );
}
