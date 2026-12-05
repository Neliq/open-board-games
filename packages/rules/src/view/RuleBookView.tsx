import type { ReactNode } from 'react';
import { Markdown } from '@obg/ui/markdown';
import type { DiagramRef, RuleBook, SectionId } from '@obg/engine';
import { strings } from './strings.en';

export interface RuleBookViewProps {
  book: RuleBook;
  /** Renders one diagram's visual; the caption is added by the view. */
  renderDiagram?(d: DiagramRef, section: SectionId, index: number): ReactNode;
}

/** Server-renderable rulebook page: no hooks, no effects. */
export function RuleBookView({ book, renderDiagram }: RuleBookViewProps) {
  return (
    <article className="mx-auto max-w-3xl space-y-10 px-4 py-8">
      <header className="space-y-3">
        <h1 className="text-3xl font-bold">{book.title}</h1>
        <p className="text-lg text-muted-foreground">{book.intro}</p>
      </header>
      <nav aria-label={strings.contents}>
        <ol className="list-decimal space-y-1 pl-6">
          {book.sections.map((s) => (
            <li key={s.id}>
              <a className="underline underline-offset-4" href={`#${s.id}`}>
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
      {book.sections.map((s) => (
        <section key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className="scroll-mt-6 space-y-4">
          <h2 id={`${s.id}-title`} className="text-2xl font-semibold">
            {s.title}
          </h2>
          <Markdown>{s.body}</Markdown>
          {(s.diagrams ?? []).map((d, i) => (
            <figure key={`${d.scenario}-${i}`} className="space-y-2">
              {renderDiagram?.(d, s.id, i)}
              <figcaption className="text-sm text-muted-foreground">{d.caption}</figcaption>
            </figure>
          ))}
        </section>
      ))}
    </article>
  );
}
