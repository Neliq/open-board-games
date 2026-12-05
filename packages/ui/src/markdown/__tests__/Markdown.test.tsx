import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Markdown } from '../Markdown';

describe('Markdown', () => {
  it('renders bold, lists and paragraphs on the server', () => {
    const html = renderToString(<Markdown>{'Hello **there**\n\n- one\n- two'}</Markdown>);
    expect(html).toContain('<strong>there</strong>');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('<p>Hello');
  });
  it('never renders raw HTML', () => {
    const html = renderToString(<Markdown>{'hi <script>alert(1)</script> <b onclick="x()">b</b>'}</Markdown>);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<b ');
    expect(html).not.toMatch(/<[^>]*onclick/);
  });
  it('applies a custom className', () => {
    expect(renderToString(<Markdown className="custom-x">hi</Markdown>)).toContain('custom-x');
  });
});
