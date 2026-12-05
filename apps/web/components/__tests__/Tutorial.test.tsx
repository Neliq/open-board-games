import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { lilyLeap, lilyLeapManifest, lilyLeapScenarios, lilyLeapTutorial } from '@obg/lily-leap';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('next/link', () => ({
  default: ({ children, ...rest }: { href: string; children: ReactNode }) => <a {...rest}>{children}</a>,
}));
vi.mock('../../lib/game-modules', () => ({
  GAMES: {
    'lily-leap': {
      manifest: lilyLeapManifest,
      def: lilyLeap,
      Table: () => <div data-testid="table" />,
      Overlay: () => <div data-testid="overlay" />,
      Scene: () => null,
      stage: { camera: { position: [0, 1, 1], target: [0, 0, 0] } },
      scenarios: lilyLeapScenarios,
      tutorial: lilyLeapTutorial,
    },
  },
}));

import Tutorial from '../Tutorial';
import { strings } from '../../lib/strings.en';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const storedKeys = () => Object.keys(localStorage).filter((k) => k.startsWith('obg:tutorial:'));

describe('Tutorial screen', () => {
  it('Skip shows the skipped card, not the win card, and records no completion [I3]', () => {
    render(<Tutorial gameId="lily-leap" />);
    fireEvent.click(screen.getByRole('button', { name: /skip/i }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain(strings.tutorial.skippedTitle);
    expect(dialog.textContent).toContain(strings.tutorial.skippedBody);
    expect(dialog.textContent).not.toContain(lilyLeapTutorial.finish.title);
    expect(storedKeys()).toEqual([]);
  });

  it('marks the finish card as modal and focuses its primary link [T8#3]', () => {
    render(<Tutorial gameId="lily-leap" />);
    fireEvent.click(screen.getByRole('button', { name: /skip/i }));
    expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('link', { name: strings.tutorial.playRealGame }));
  });
});

describe('Tutorial coach layout', () => {
  it('docks the coach bottom-right from sm up, under the HUD on phones', () => {
    render(<Tutorial gameId="lily-leap" />);
    const dock = screen.getByTestId('coach-dock').classList;
    for (const c of ['top-[8.5rem]', 'sm:top-auto', 'sm:left-auto', 'right-3', 'sm:bottom-28', 'lg:bottom-6', 'lg:w-[22rem]']) {
      expect(dock).toContain(c);
    }
    expect(dock).not.toContain('sm:right-auto');
  });
});
