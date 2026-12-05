import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { lilyLeapRules } from '@obg/lily-leap';

vi.mock('next/dynamic', () => ({
  default: () =>
    function Placeholder() {
      return <div data-testid="diagram-placeholder" />;
    },
}));
vi.mock('next/link', () => ({
  default: (p: { href: string; children: ReactNode }) => <a href={p.href}>{p.children}</a>,
}));

import { RulesButton } from '../RulesButton';

afterEach(cleanup);

describe('RulesButton', () => {
  it('opens a panel with every rulebook section and a link to the full page', () => {
    render(<RulesButton gameId="lily-leap" />);
    const trigger = screen.getByRole('button', { name: 'Rules' });
    expect(trigger.getAttribute('data-tutorial-id')).toBe('rules');
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    for (const s of lilyLeapRules.sections) expect(dialog.textContent).toContain(s.title);
    expect(screen.getByRole('link', { name: 'Open full rules' }).getAttribute('href')).toBe(
      '/games/lily-leap/rules',
    );
  });
});
