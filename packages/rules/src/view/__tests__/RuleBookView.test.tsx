import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { lilyLeapRules } from '@obg/lily-leap';
import type { RuleBook } from '../../index';
import { RuleBookView } from '../RuleBookView';

describe('RuleBookView', () => {
  const html = renderToString(<RuleBookView book={lilyLeapRules} />);

  it('renders the Lily Leap rulebook on the server with six sections and no scripts', () => {
    expect(html.match(/<h2/g)).toHaveLength(6);
    expect(html).toContain('id="special"');
    expect(html).not.toContain('<script');
    expect(html).toMatch(/<h1[^>]*>Lily Leap/);
  });

  it('has a contents nav linking every section', () => {
    expect(html).toContain('<nav');
    for (const s of lilyLeapRules.sections) {
      expect(html).toContain(`href="#${s.id}"`);
      expect(html).toContain(`aria-labelledby="${s.id}-title"`);
    }
  });

  it('renders markdown bodies', () => {
    const book: RuleBook = {
      ...lilyLeapRules,
      sections: lilyLeapRules.sections.map((s, i) => (i === 0 ? { ...s, body: 'a **bold** word' } : s)),
    };
    expect(renderToString(<RuleBookView book={book} />)).toContain('<strong>bold</strong>');
  });

  it('calls renderDiagram for every diagram and wraps it with its caption', () => {
    const calls: [string, string, number][] = [];
    const out = renderToString(
      <RuleBookView
        book={lilyLeapRules}
        renderDiagram={(d, section, index) => {
          calls.push([d.scenario, section, index]);
          return <div data-testid={`d-${d.scenario}`} />;
        }}
      />,
    );
    expect(calls).toEqual([
      ['first-hop', 'overview', 0],
      ['setup', 'setup', 0],
      ['carry-stack', 'turn', 0],
      ['fork', 'special', 0],
      ['back-die', 'special', 1],
      ['crack-sink', 'special', 2],
      ['reach-lotus', 'winning', 0],
    ]);
    expect(out.match(/<figcaption/g)).toHaveLength(7);
    expect(out).toContain('data-testid="d-fork"');
  });

  it('still shows captions without a renderDiagram', () => {
    expect(html.match(/<figcaption/g)).toHaveLength(7);
  });
});
