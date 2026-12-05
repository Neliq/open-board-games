import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@obg/ui/components/button';
import { Markdown } from '@obg/ui/markdown';
import type { TutorialPhase, TutorialStep } from '../index';
import { strings } from './strings.en';

/** After a step change, a Next click this soon is the tail of a double click or a key repeat. */
const NEXT_GUARD_MS = 400;

/** The tutorial's speech bubble: coach text, progress, hint, Next (click steps only), Skip, Restart. */
export function CoachBubble(p: {
  step: TutorialStep;
  index: number;
  total: number;
  phase: TutorialPhase;
  hint: string | null;
  onNext(): void;
  onSkip(): void;
  onRestart(): void;
  extra?: ReactNode;
}) {
  const { step, index, total, phase, hint } = p;
  // The Next button stays mounted (and focused) across steps, so a double click or a held Enter
  // would otherwise advance twice. Not keyed by step: that would drop keyboard focus.
  const shownAt = useRef(Number.NEGATIVE_INFINITY);
  const mounted = useRef(false);
  useEffect(() => {
    if (mounted.current) shownAt.current = Date.now();
    mounted.current = true;
  }, [step.id]);
  const onNext = () => {
    if (Date.now() - shownAt.current < NEXT_GUARD_MS) return;
    p.onNext();
  };
  return (
    <section
      aria-label={strings.coachLabel}
      className="flex max-h-[22dvh] w-full max-w-md flex-col gap-2 overflow-y-auto rounded-xl border bg-card/95 p-3 sm:max-h-[38dvh] sm:gap-3 sm:p-4 text-card-foreground shadow-lg"
    >
      <div
        role="img"
        aria-label={strings.stepLabel(index + 1, total)}
        className="flex items-center gap-1.5"
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={`size-2 rounded-full ${i < index ? 'bg-primary' : i === index ? 'bg-primary ring-2 ring-primary/40' : 'bg-muted-foreground/40'}`}
          />
        ))}
      </div>
      <Markdown className="text-sm">{step.coach}</Markdown>
      <div role="status" className="min-h-5 text-destructive">
        {hint ? <Markdown className="text-sm font-medium">{hint}</Markdown> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {phase === 'click' && <Button onClick={onNext}>{strings.next}</Button>}
        <Button variant="outline" size="sm" onClick={p.onRestart}>
          {strings.restart}
        </Button>
        <Button variant="ghost" size="sm" onClick={p.onSkip}>
          {strings.skip}
        </Button>
        {p.extra}
      </div>
    </section>
  );
}
