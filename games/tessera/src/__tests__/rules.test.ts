import { describe, expect, it } from 'vitest';
import { SECTION_ORDER, validateRuleBook } from '@obg/engine';
import { tesseraRules } from '../rules.en';
import { tesseraScenarios } from '../scenarios';

const text = tesseraRules.sections.map((s) => s.body).join('\n');
const diagrams = tesseraRules.sections.flatMap((s) => s.diagrams ?? []);

describe('tessera rulebook', () => {
  it('is valid against the scenario ids', () => {
    expect(validateRuleBook(tesseraRules, Object.keys(tesseraScenarios))).toEqual([]);
  });

  it('has the six sections in order', () => {
    expect(tesseraRules.sections.map((s) => s.id)).toEqual([...SECTION_ORDER]);
    expect(tesseraRules.gameId).toBe('tessera');
  });

  it('shows every teaching scenario once', () => {
    expect(diagrams.map((d) => d.scenario).sort()).toEqual(Object.keys(tesseraScenarios).sort());
    expect(diagrams.every((d) => d.caption.length > 0)).toBe(true);
  });

  it('states the board sizes, the corner rule, being out and the scoring', () => {
    expect(text).toMatch(/\*\*14 by 14\*\* for two players, \*\*20 by 20\*\* for three or four/);
    expect(text).toMatch(/\*\*cover your corner square\*\*/);
    expect(text).toMatch(/\*\*corner to corner\*\*/);
    expect(text).toMatch(/\*\*along an edge\*\*/);
    expect(text).toMatch(/\*\*out\*\*/);
    expect(text).toMatch(/\*\*10 points\*\*/);
    expect(text).toMatch(/\*\*share\*\*/);
  });

  it('has no raw HTML', () => {
    expect(text).not.toMatch(/<[a-z/]/i);
  });
});
