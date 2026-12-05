import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { TutorialPhase, TutorialStep } from '../../index';
import { CoachBubble } from '../CoachBubble';
import { strings } from '../strings.en';

afterEach(cleanup);

const step: TutorialStep = { id: 's', coach: 'Roll the **green** die.', continue: 'click' };

function setup(o: { phase?: TutorialPhase; hint?: string | null; index?: number; total?: number } = {}) {
  const h = { onNext: vi.fn(), onSkip: vi.fn(), onRestart: vi.fn() };
  render(
    <CoachBubble
      step={step}
      index={o.index ?? 2}
      total={o.total ?? 8}
      phase={o.phase ?? 'click'}
      hint={o.hint ?? null}
      extra={<span>extra-slot</span>}
      {...h}
    />,
  );
  return h;
}

describe('CoachBubble', () => {
  it('renders the coach markdown and the extra slot', () => {
    setup();
    expect(screen.getByText('green').tagName).toBe('STRONG');
    expect(screen.getByText('extra-slot')).toBeTruthy();
  });

  it('shows Next only in the click phase', () => {
    for (const phase of ['move', 'animating', 'opponents', 'done'] as const) {
      cleanup();
      setup({ phase });
      expect(screen.queryByRole('button', { name: strings.next })).toBeNull();
    }
    cleanup();
    const h = setup({ phase: 'click' });
    fireEvent.click(screen.getByRole('button', { name: strings.next }));
    expect(h.onNext).toHaveBeenCalledTimes(1);
  });

  it('puts the hint in a status region', () => {
    setup({ phase: 'move', hint: 'Use the green die.' });
    expect(screen.getByRole('status').textContent).toBe('Use the green die.');
  });

  it('keeps an empty status region when there is no hint', () => {
    setup({ phase: 'move' });
    expect(screen.getByRole('status').textContent).toBe('');
  });

  it('labels the progress dots "Step 3 of 8" for index 2 of 8', () => {
    setup({ index: 2, total: 8 });
    expect(screen.getByLabelText('Step 3 of 8')).toBeTruthy();
  });

  it('Skip and Restart call their handlers', () => {
    const h = setup();
    fireEvent.click(screen.getByRole('button', { name: strings.skip }));
    fireEvent.click(screen.getByRole('button', { name: strings.restart }));
    expect(h.onSkip).toHaveBeenCalledTimes(1);
    expect(h.onRestart).toHaveBeenCalledTimes(1);
  });

  it('ignores a second Next click right after the step changes, but not one 400 ms later [I2]', () => {
    vi.useFakeTimers();
    try {
      const h = { onNext: vi.fn(), onSkip: vi.fn(), onRestart: vi.fn() };
      const bubble = (id: string) => (
        <CoachBubble step={{ ...step, id }} index={0} total={3} phase="click" hint={null} {...h} />
      );
      const { rerender } = render(bubble('a'));
      // The learner's first click moves to the next step; the same button stays under the cursor.
      fireEvent.click(screen.getByRole('button', { name: strings.next }));
      rerender(bubble('b'));
      fireEvent.click(screen.getByRole('button', { name: strings.next }));
      expect(h.onNext).toHaveBeenCalledTimes(1);
      act(() => {
        vi.advanceTimersByTime(400);
      });
      fireEvent.click(screen.getByRole('button', { name: strings.next }));
      expect(h.onNext).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
