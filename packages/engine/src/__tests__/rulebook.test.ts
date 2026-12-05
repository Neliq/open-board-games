import { describe, expect, it } from 'vitest';
import { SECTION_ORDER, validateRuleBook, type RuleBook, type SectionId } from '../rulebook';

const book = (order: readonly SectionId[] = SECTION_ORDER): RuleBook => ({
  gameId: 'g',
  title: 'G',
  intro: 'Intro',
  sections: order.map((id) => ({ id, title: id, body: `body ${id}` })),
});

describe('validateRuleBook', () => {
  it('accepts a valid six-section book', () => {
    expect(validateRuleBook(book(), [])).toEqual([]);
  });
  it('reports sections out of order', () => {
    const order = ['overview', 'components', 'turn', 'setup', 'special', 'winning'] as const;
    expect(validateRuleBook(book(order), [])).toEqual([
      'section 2: expected setup, got turn',
      'section 3: expected turn, got setup',
    ]);
  });
  it('reports a missing section', () => {
    const b = book();
    b.sections.pop();
    expect(validateRuleBook(b, [])).toEqual(['missing section winning']);
  });
  it('reports a duplicate section', () => {
    const b = book();
    b.sections.push({ id: 'winning', title: 'again', body: '' });
    expect(validateRuleBook(b, [])).toEqual(['duplicate section winning']);
  });
  it('reports an unknown diagram scenario', () => {
    const b = book();
    b.sections[4]!.diagrams = [
      { scenario: 'fork', caption: 'ok' },
      { scenario: 'nope', caption: 'x' },
    ];
    expect(validateRuleBook(b, ['fork'])).toEqual(['special: unknown scenario nope']);
  });
});
