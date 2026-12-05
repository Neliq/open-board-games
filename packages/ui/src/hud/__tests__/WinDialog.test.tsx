import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WinDialog } from '../WinDialog';

afterEach(cleanup);

describe('WinDialog', () => {
  const setup = (open = true) => {
    const onPlayAgain = vi.fn();
    const onHome = vi.fn();
    render(
      <WinDialog open={open} winnerNames={['Ana', 'Bo']} reveal={<p>REVEAL</p>} onPlayAgain={onPlayAgain} onHome={onHome} />,
    );
    return { onPlayAgain, onHome };
  };

  it('shows winners and reveal, and fires callbacks', () => {
    const { onPlayAgain, onHome } = setup();
    expect(screen.getByText(/Ana/)).toBeTruthy();
    expect(screen.getByText(/Bo/)).toBeTruthy();
    expect(screen.getByText('REVEAL')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(onPlayAgain).toHaveBeenCalledTimes(1);
    expect(onHome).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when closed', () => {
    setup(false);
    expect(screen.queryByText('REVEAL')).toBeNull();
  });
});
