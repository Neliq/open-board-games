import { describe, expect, it } from 'vitest';
import { lilyLeap } from '../definition';
import { lilyLeapManifest } from '../manifest';

describe('lilyLeapManifest', () => {
  it('matches the game definition', () => {
    expect(lilyLeapManifest.id).toBe(lilyLeap.id);
    expect(lilyLeapManifest.players).toEqual(lilyLeap.players);
    expect(lilyLeapManifest.name).toBe('Lily Leap');
    expect(lilyLeapManifest.minutes).toBe(15);
  });
});
