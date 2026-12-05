'use client';

import dynamic from 'next/dynamic';
import { strings } from '../lib/strings.en';

// The tutorial table (three.js / R3F) only ever runs in the browser.
const Tutorial = dynamic(() => import('./Tutorial'), {
  ssr: false,
  loading: () => (
    <p role="status" className="flex h-dvh items-center justify-center text-muted-foreground">
      {strings.tutorial.loading}
    </p>
  ),
});

/** Client entry for `/learn/<id>`. */
export function LearnGame(p: { gameId: string }) {
  return <Tutorial gameId={p.gameId} />;
}
