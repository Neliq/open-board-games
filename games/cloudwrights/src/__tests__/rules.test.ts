import { describe, expect, it } from 'vitest';
import { SECTION_ORDER, validateRuleBook } from '@obg/engine';
import { cloudwrightsRules } from '../rules.en';
import { cloudwrightsScenarios } from '../scenarios';

const text = cloudwrightsRules.sections.map((s) => s.body).join('\n');
const diagrams = cloudwrightsRules.sections.flatMap((s) => s.diagrams ?? []);

describe('cloudwrights rulebook', () => {
  it('is valid against the scenario ids', () => {
    expect(validateRuleBook(cloudwrightsRules, Object.keys(cloudwrightsScenarios))).toEqual([]);
  });

  it('has the six sections in order', () => {
    expect(cloudwrightsRules.sections.map((s) => s.id)).toEqual([...SECTION_ORDER]);
    expect(cloudwrightsRules.gameId).toBe('cloudwrights');
  });

  it('shows every teaching scenario once', () => {
    expect(diagrams.length).toBeGreaterThanOrEqual(4);
    expect(diagrams.map((d) => d.scenario).sort()).toEqual(Object.keys(cloudwrightsScenarios).sort());
    expect(diagrams.every((d) => d.caption.length > 0)).toBe(true);
  });

  it('states the win, hold limit, offer limit, gold and roller-only rules', () => {
    expect(text).toMatch(/12 points/);
    expect(text).toMatch(/more than \*\*10\*\* resources/);
    expect(text).toMatch(/3 offers/);
    expect(text).toMatch(/1 gold/);
    expect(text).toMatch(/Only you collect/);
    expect(text).toMatch(/one event per turn/);
  });

  it('has no raw HTML or tables (the renderer has no GFM)', () => {
    expect(text).not.toMatch(/<[a-z/]/i);
    expect(text).not.toMatch(/^\|/m);
  });
});
