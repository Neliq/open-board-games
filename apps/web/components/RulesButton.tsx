'use client';

import Link from 'next/link';
import { Button } from '@obg/ui/components/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@obg/ui/components/sheet';
import { RuleBookView } from '@obg/rules/view';
import { findRuleBook } from '../lib/games';
import { strings } from '../lib/strings.en';
import { ClientDiagram } from './ClientDiagram';
import { ClientDiagramHost } from './ClientDiagramHost';

/** In-game rules panel: the rulebook and its diagrams in a side sheet, plus a link to the full page. */
export function RulesButton(p: { gameId: string }) {
  const book = findRuleBook(p.gameId);
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" data-tutorial-id="rules">
          {strings.game.rules}
        </Button>
      </SheetTrigger>
      <SheetContent aria-describedby={undefined} className="gap-0 sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{strings.game.rulesTitle}</SheetTitle>
          <Link href={`/games/${p.gameId}/rules`} className="text-sm underline underline-offset-4">
            {strings.game.openFullRules}
          </Link>
        </SheetHeader>
        {book ? (
          // `panel`: the sheet slides in with a CSS transform, which would break `position: fixed`.
          // The host does not scroll; the scroller is its child, so the canvas covers only the
          // visible area (not the whole scroll content).
          <ClientDiagramHost mode="panel" className="min-h-0 flex-1">
            <div className="h-full overflow-y-auto">
              <RuleBookView book={book} renderDiagram={(d) => <ClientDiagram gameId={p.gameId} diagram={d} />} />
            </div>
          </ClientDiagramHost>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
