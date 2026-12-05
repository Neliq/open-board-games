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
      <SheetContent aria-describedby={undefined} className="overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{strings.game.rulesTitle}</SheetTitle>
          <Link href={`/games/${p.gameId}/rules`} className="text-sm underline underline-offset-4">
            {strings.game.openFullRules}
          </Link>
        </SheetHeader>
        {book ? (
          // `absolute`: the sheet slides in with a CSS transform, which would break `position: fixed`.
          <ClientDiagramHost mode="absolute">
            <RuleBookView book={book} renderDiagram={(d) => <ClientDiagram gameId={p.gameId} diagram={d} />} />
          </ClientDiagramHost>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
