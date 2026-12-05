import { describe, expect, it } from 'vitest';
import { createScenarioMatch, validateTutorial } from '@obg/engine';
import { BOARDS } from '../board';
import { lilyLeap } from '../definition';
import { lilyLeapTutorial } from '../tutorial.en';

const steps = lilyLeapTutorial.steps;

describe('lily leap tutorial', () => {
  it('replays headlessly through the real engine', () => {
    expect(validateTutorial(lilyLeap, lilyLeapTutorial)).toEqual([]);
  });

  it('teaches the eight lessons in order', () => {
    expect(steps.map((s) => s.id)).toEqual([
      'secret',
      'pool',
      'first-move',
      'carry',
      'fork',
      'sink',
      'back',
      'lotus',
    ]);
  });

  it('the learner is p0 and the first two steps are click steps', () => {
    expect(lilyLeapTutorial.learner).toBe('p0');
    expect(steps[0]).toMatchObject({ continue: 'click', highlight: ['ui:peek'] });
    expect(steps[1]).toMatchObject({ continue: 'click' });
    expect(steps[1]?.highlight?.every((h) => h.startsWith('die:'))).toBe(true);
  });

  it('every move step has a hint, and highlights its die, frog and a pad', () => {
    for (const s of steps.filter((x) => x.expect)) {
      const { color } = s.expect!.payload as { color: string };
      expect(s.hint, s.id).toBeTruthy();
      expect(s.highlight, s.id).toEqual(
        expect.arrayContaining([`die:${color}`, `frog:${color}`]),
      );
      expect(s.highlight?.some((h) => h.startsWith('pad:') || h === 'bank'), s.id).toBe(true);
    }
  });

  it('has coach text everywhere, as markdown strings', () => {
    for (const s of steps) expect(s.coach.length, s.id).toBeGreaterThan(20);
    expect(lilyLeapTutorial.finish.title).toBeTruthy();
    expect(lilyLeapTutorial.finish.body).toBeTruthy();
  });

  it("[RF5] never names the opponent's colour as theirs", () => {
    const texts = [
      ...steps.flatMap((s) => [s.coach, s.hint ?? '']),
      lilyLeapTutorial.finish.title,
      lilyLeapTutorial.finish.body,
    ].join('\n');
    expect(texts).not.toMatch(/(opponent|rival)'?s? (frog|colou?r)|their (frog|colou?r)|\bred\b[^.]*\b(theirs|their)\b/i);
  });

  it('every highlight id resolves: an entity, a board pad, the bank or a ui id', () => {
    const start = createScenarioMatch(lilyLeap, lilyLeapTutorial.scenario);
    for (const s of steps) {
      for (const h of s.highlight ?? []) {
        if (h.startsWith('ui:') || h === 'bank') continue;
        const ok = h.startsWith('pad:') ? h.slice(4) in BOARDS.river.nodes : h in start.table.entities;
        expect(ok, `${s.id}: ${h}`).toBe(true);
      }
    }
  });

  it('the back step lights the bank and the fork step lights only the upper route', () => {
    expect(steps.find((s) => s.id === 'back')?.highlight).toContain('bank');
    const fork = steps.find((s) => s.id === 'fork')!.highlight!;
    expect(fork).toContain('pad:u1');
    expect(fork).not.toContain('pad:v1');
  });
});
