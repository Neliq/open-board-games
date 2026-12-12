import { describe, expect, it } from 'vitest';
import { ironMeridian } from '../definition';
import { ironMeridianManifest } from '../manifest';

describe('ironMeridianManifest', () => {
  it('matches the game definition', () => {
    expect(ironMeridianManifest.id).toBe(ironMeridian.id);
    expect(ironMeridianManifest.players).toEqual(ironMeridian.players);
  });
});
