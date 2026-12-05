import { describe, expect, it } from 'vitest';
import { tessera } from '../definition';
import { tesseraManifest } from '../manifest';

describe('tesseraManifest', () => {
  it('matches the game definition', () => {
    expect(tesseraManifest.id).toBe(tessera.id);
    expect(tesseraManifest.players).toEqual(tessera.players);
    expect(tesseraManifest.name).toBe('Tessera');
  });
});
