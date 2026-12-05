import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PlayerPanel } from '../PlayerPanel';
import { TurnBanner } from '../TurnBanner';

afterEach(cleanup);

const seats = [
  { id: 'p1', name: 'Ana', kind: 'human' as const },
  { id: 'p2', name: 'Robo', kind: 'bot' as const },
];

describe('PlayerPanel', () => {
  it('marks the current seat and badges bots', () => {
    render(<PlayerPanel seats={seats} current="p2" />);
    const items = screen.getAllByRole('listitem');
    expect(items[0]?.getAttribute('aria-current')).toBeNull();
    expect(items[1]?.getAttribute('aria-current')).toBe('true');
    expect(screen.getAllByText('Bot')).toHaveLength(1);
    expect(items[1]?.textContent).toContain('Bot');
  });

  it('flags winners', () => {
    render(<PlayerPanel seats={seats} current="p1" winners={['p1']} />);
    expect(screen.getByText('Winner')).toBeTruthy();
  });
});

describe('TurnBanner', () => {
  it('names the player and notes bots', () => {
    const { rerender } = render(<TurnBanner name="Ana" isBot={false} />);
    expect(screen.getByText("Ana's turn")).toBeTruthy();
    rerender(<TurnBanner name="Robo" isBot />);
    expect(screen.getByText("Robo's turn")).toBeTruthy();
    expect(screen.getByText('Bot')).toBeTruthy();
  });
});
