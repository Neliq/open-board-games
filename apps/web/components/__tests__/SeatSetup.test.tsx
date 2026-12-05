import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SeatSetup } from '../SeatSetup';

afterEach(cleanup);

const players = { min: 2, max: 5 };
const nameInputs = () => screen.getAllByRole('textbox');
const start = () => screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement;
const count = () => screen.getByRole('combobox', { name: 'Players' }) as HTMLSelectElement;

describe('SeatSetup', () => {
  it('offers counts clamped to the manifest range and shows one row per seat', () => {
    render(<SeatSetup players={players} onStart={() => {}} />);
    expect(Array.from(count().options).map((o) => o.value)).toEqual(['2', '3', '4', '5']);
    fireEvent.change(count(), { target: { value: '4' } });
    expect(nameInputs()).toHaveLength(4);
  });

  it('disables Start and shows the error when a name is cleared', () => {
    render(<SeatSetup players={players} onStart={() => {}} />);
    expect(start().disabled).toBe(false);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(nameInputs()[0]!, { target: { value: '' } });
    expect(start().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toMatch(/name/i);
  });

  it('calls onStart with the validated seats', () => {
    const onStart = vi.fn();
    render(<SeatSetup players={players} onStart={onStart} />);
    fireEvent.change(count(), { target: { value: '3' } });
    fireEvent.change(nameInputs()[0]!, { target: { value: ' Ana ' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Player 2 type' }), { target: { value: 'bot' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Player 3 type' }), { target: { value: 'bot' } });
    fireEvent.click(start());
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledWith([
      { id: 'p1', name: 'Ana', kind: 'human' },
      { id: 'p2', name: 'Player 2', kind: 'bot' },
      { id: 'p3', name: 'Player 3', kind: 'bot' },
    ]);
  });
});
