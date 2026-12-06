import { describe, expect, it } from 'vitest';
import { cloudwrights } from '../definition';
import { cloudwrightsManifest } from '../manifest';

describe('cloudwrightsManifest', () => {
  it('matches the game definition', () => {
    expect(cloudwrightsManifest.id).toBe(cloudwrights.id);
    expect(cloudwrightsManifest.players).toEqual(cloudwrights.players);
    expect(cloudwrightsManifest.name).toBe('Cloudwrights');
    expect(cloudwrightsManifest.accent).toBe('#5b8fd9');
    expect(cloudwrightsManifest.minutes).toBe(45);
  });
});
