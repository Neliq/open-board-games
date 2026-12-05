import { describe, expect, it } from 'vitest';
import type { Seat } from '@obg/engine';
import { canPeek } from '../peek';

const seat = (id: string, kind: Seat['kind']): Seat => ({ id, name: id, kind });
const solo = [seat('p1', 'human'), seat('p2', 'bot'), seat('p3', 'bot')];
const duo = [seat('p1', 'human'), seat('p2', 'human'), seat('p3', 'bot')];

describe('canPeek', () => {
  it('with one human, allows Peek on the human turn and on bot turns', () => {
    expect(canPeek(solo, 'p1', 'p1')).toBe(true);
    expect(canPeek(solo, 'spectator', 'p2')).toBe(true);
  });
  it('with no humans, never', () => {
    expect(canPeek([seat('p1', 'bot'), seat('p2', 'bot')], 'spectator', 'p1')).toBe(false);
  });
  it('with two or more humans, only for the current human once the hand-off is confirmed', () => {
    expect(canPeek(duo, 'p1', 'p1')).toBe(true);
    expect(canPeek(duo, 'spectator', 'p1')).toBe(false); // behind the hand-off
    expect(canPeek(duo, 'spectator', 'p3')).toBe(false); // bot turn: nobody holds the device
    expect(canPeek(duo, 'p1', 'p2')).toBe(false); // viewer is not the current player
  });
});
