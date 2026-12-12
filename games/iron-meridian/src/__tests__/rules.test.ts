import { describe, expect, it } from 'vitest';
import { SECTION_ORDER, validateRuleBook } from '@obg/engine';
import { ironMeridianRules } from '../rules.en';
import { ironMeridianScenarios } from '../scenarios';

const text = ironMeridianRules.sections.map((s) => s.body).join('\n');
const diagrams = ironMeridianRules.sections.flatMap((s) => s.diagrams ?? []);

describe('iron meridian rulebook', () => {
  it('is valid, in order, and shows every teaching scenario once', () => {
    expect(validateRuleBook(ironMeridianRules, Object.keys(ironMeridianScenarios))).toEqual([]);
    expect(ironMeridianRules.sections.map((s) => s.id)).toEqual([...SECTION_ORDER]);
    expect(diagrams.map((d) => d.scenario).sort()).toEqual(Object.keys(ironMeridianScenarios).sort());
  });

  it('has no raw HTML', () => {
    expect(text).not.toMatch(/<[a-z/]/i);
  });
});
