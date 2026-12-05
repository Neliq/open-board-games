import { describe, expect, it } from 'vitest';
import { gemGuild } from '../definition';
import { gemGuildManifest } from '../manifest';

describe('gemGuildManifest', () => {
  it('matches the game definition', () => {
    expect(gemGuildManifest.id).toBe(gemGuild.id);
    expect(gemGuildManifest.players).toEqual(gemGuild.players);
    expect(gemGuildManifest.name).toBe('Gem Guild');
    expect(gemGuildManifest.accent).toBe('#b8862f');
  });
});
