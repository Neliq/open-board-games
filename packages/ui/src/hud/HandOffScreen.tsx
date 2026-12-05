import type { ReactNode } from 'react';
import { Button } from '@obg/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@obg/ui/components/card';
import { strings } from '../strings.en';

/** Full-screen cover shown between human turns so the next player can take the device. */
export function HandOffScreen(p: { name: string; onContinue(): void; peek?: ReactNode }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hud-handoff-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background p-4"
    >
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle id="hud-handoff-title" className="text-2xl">
            {strings.passTo(p.name)}
          </CardTitle>
          <CardDescription>{strings.handOffHint}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4">
          {p.peek}
          <Button type="button" size="lg" autoFocus onClick={p.onContinue}>
            {strings.continue}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
