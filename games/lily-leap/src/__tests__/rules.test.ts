import { describe, expect, it } from 'vitest';
import { SECTION_ORDER, validateRuleBook } from '@obg/engine';
import { lilyLeapRules } from '../rules.en';
import { lilyLeapScenarios } from '../scenarios';

const text = lilyLeapRules.sections.map((s) => s.body).join('\n');

describe('lily leap rulebook', () => {
  it('is valid against the scenario ids', () => {
    expect(validateRuleBook(lilyLeapRules, Object.keys(lilyLeapScenarios))).toEqual([]);
  });
  it('has the six sections in order', () => {
    expect(lilyLeapRules.sections.map((s) => s.id)).toEqual([...SECTION_ORDER]);
    expect(lilyLeapRules.gameId).toBe('lily-leap');
  });
  it('maps diagrams to the scenarios', () => {
    const map = Object.fromEntries(
      lilyLeapRules.sections.map((s) => [s.id, (s.diagrams ?? []).map((d) => d.scenario)]),
    );
    expect(map).toEqual({
      overview: ['first-hop'],
      components: [],
      setup: ['setup'],
      turn: ['carry-stack'],
      special: ['fork', 'back-die', 'crack-sink'],
      winning: ['reach-lotus'],
    });
  });
  it('states the dice, reroll, cracked-pad and tie rules', () => {
    expect(text).toContain('1, 1, 2, 2, 3');
    expect(text).toContain('↩');
    expect(text).toMatch(/2 dice/);
    expect(text).toMatch(/second time|2nd landing/i);
    expect(text).toMatch(/shared/i);
  });
  it('has no raw HTML', () => {
    expect(text).not.toMatch(/<[a-z/]/i);
  });
});
