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
    ], undefined);
  });
});

describe('SeatSetup maps', () => {
  const maps = [
    { id: 'pond', name: 'Pond' },
    { id: 'sakura', name: 'Sakura' },
  ];
  const mapSelect = () => screen.queryByRole('combobox', { name: 'Map' }) as HTMLSelectElement | null;

  it('offers a Map select defaulting to the first map and passes the chosen id to onStart', () => {
    const onStart = vi.fn();
    render(<SeatSetup players={players} maps={maps} onStart={onStart} />);
    expect(mapSelect()!.value).toBe('pond');
    fireEvent.change(mapSelect()!, { target: { value: 'sakura' } });
    fireEvent.click(start());
    expect(onStart.mock.calls[0]![1]).toBe('sakura');
  });

  it('hides the select with one map and still reports it', () => {
    const onStart = vi.fn();
    render(<SeatSetup players={players} maps={maps.slice(0, 1)} onStart={onStart} />);
    expect(mapSelect()).toBeNull();
    fireEvent.click(start());
    expect(onStart.mock.calls[0]![1]).toBe('pond');
  });

  it('has no select and no map without maps', () => {
    const onStart = vi.fn();
    render(<SeatSetup players={players} onStart={onStart} />);
    expect(mapSelect()).toBeNull();
    fireEvent.click(start());
    expect(onStart.mock.calls[0]![1]).toBeUndefined();
  });
});
