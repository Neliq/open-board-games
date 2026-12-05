import { describe, expect, it } from 'vitest';
import { SECTION_ORDER, validateRuleBook } from '@obg/engine';
import { gemGuildRules } from '../rules.en';
import { gemGuildScenarios } from '../scenarios';

const text = gemGuildRules.sections.map((s) => s.body).join('\n');
const diagrams = gemGuildRules.sections.flatMap((s) => s.diagrams ?? []);

describe('gem guild rulebook', () => {
  it('is valid against the scenario ids', () => {
    expect(validateRuleBook(gemGuildRules, Object.keys(gemGuildScenarios))).toEqual([]);
  });

  it('has the six sections in order', () => {
    expect(gemGuildRules.sections.map((s) => s.id)).toEqual([...SECTION_ORDER]);
    expect(gemGuildRules.gameId).toBe('gem-guild');
  });

  it('shows every teaching scenario once', () => {
    expect(diagrams.map((d) => d.scenario).sort()).toEqual(Object.keys(gemGuildScenarios).sort());
    expect(diagrams.every((d) => d.caption.length > 0)).toBe(true);
  });

  it('states the supply, take-two, reserve, token-limit, noble and end rules', () => {
    expect(text).toMatch(/\*\*4\*\* of each colour with 2 players, \*\*5\*\* with 3 players and \*\*7\*\* with 4/);
    expect(text).toMatch(/at least 4/);
    expect(text).toMatch(/at most \*\*3\*\* reserved/);
    expect(text).toMatch(/\*\*10 tokens\*\*/);
    expect(text).toMatch(/Only one noble/);
    expect(text).toMatch(/15 prestige/);
    expect(text).toMatch(/fewest cards/);
    expect(text).toMatch(/share/);
  });

  it('has no raw HTML', () => {
    expect(text).not.toMatch(/<[a-z/]/i);
  });
});
