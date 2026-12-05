import { describe, expect, it } from 'vitest';
import { defaultSeats, parseSeed, validateSeats, type SeatConfig } from '../seats';

const P = { min: 2, max: 5 };
const humans = (n: number): SeatConfig[] =>
  Array.from({ length: n }, (_, i) => ({ name: `P${i + 1}`, kind: 'human' as const }));

describe('defaultSeats', () => {
  it('names seats "Player 1".. and makes them all human', () => {
    expect(defaultSeats(3)).toEqual([
      { name: 'Player 1', kind: 'human' },
      { name: 'Player 2', kind: 'human' },
      { name: 'Player 3', kind: 'human' },
    ]);
  });
});

describe('validateSeats', () => {
  it('rejects too few and too many seats', () => {
    expect(validateSeats(humans(1), P).ok).toBe(false);
    expect(validateSeats(humans(6), P).ok).toBe(false);
  });

  it('accepts 2 to 5 seats', () => {
    for (let n = 2; n <= 5; n++) expect(validateSeats(humans(n), P).ok).toBe(true);
  });

  it('rejects an empty or whitespace-only name', () => {
    const r = validateSeats([{ name: '  ', kind: 'human' }, { name: 'B', kind: 'bot' }], P);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/name/i);
  });

  it('rejects duplicate names after trimming', () => {
    const r = validateSeats([{ name: 'Ana', kind: 'human' }, { name: ' Ana ', kind: 'bot' }], P);
    expect(r.ok).toBe(false);
  });

  it('returns seats p1..pn with trimmed names and kinds', () => {
    const r = validateSeats(
      [
        { name: ' Ana ', kind: 'human' },
        { name: 'Bo', kind: 'bot' },
        { name: 'Cy', kind: 'bot' },
      ],
      P,
    );
    expect(r).toEqual({
      ok: true,
      seats: [
        { id: 'p1', name: 'Ana', kind: 'human' },
        { id: 'p2', name: 'Bo', kind: 'bot' },
        { id: 'p3', name: 'Cy', kind: 'bot' },
      ],
    });
  });
});

describe('parseSeed', () => {
  it('reads an integer seed', () => {
    expect(parseSeed('42')).toBe(42);
  });

  it('falls back to a random finite integer for garbage or absence', () => {
    for (const q of ['abc', null, '', '1.5x', 'NaN']) {
      const s = parseSeed(q);
      expect(Number.isInteger(s)).toBe(true);
    }
  });
});
