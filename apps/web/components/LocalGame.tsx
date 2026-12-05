'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import type { Seat } from '@obg/client';
import type { GameManifest } from '@obg/engine';
import { Button } from '@obg/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@obg/ui/components/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@obg/ui/components/dialog';
import { strings } from '../lib/strings.en';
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

/** Placeholder until Plan 3 ships the rulebook. */
function RulesButton() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {strings.game.rules}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{strings.game.rulesTitle}</DialogTitle>
          <DialogDescription>{strings.game.rulesComingSoon}</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}

type Phase = { kind: 'setup' } | { kind: 'playing'; seats: Seat[] };

/** Hot-seat flow for one game: seat setup, then the match. */
export function LocalGame(p: { manifest: GameManifest; seed: number }) {
  const { manifest } = p;
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' });

  if (phase.kind === 'playing') {
    return (
      <div className="relative">
        <Match gameId={manifest.id} seats={phase.seats} seed={p.seed} />
        <div className="absolute bottom-3 right-3">
          <RulesButton />
        </div>
      </div>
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
          <RulesButton />
        </CardHeader>
        <CardContent>
          <SeatSetup players={manifest.players} onStart={(seats) => setPhase({ kind: 'playing', seats })} />
        </CardContent>
      </Card>
    </main>
  );
}
