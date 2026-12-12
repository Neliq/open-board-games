import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOG, findManifest, findPreview, findRuleBook } from '../games';
import { GAMES } from '../game-modules';

describe('game registry', () => {
  it('has a playable module for every catalog entry, with the same manifest', () => {
    expect(Object.keys(GAMES).sort()).toEqual(CATALOG.map((g) => g.id).sort());
    for (const g of CATALOG) expect(GAMES[g.id]?.manifest).toBe(g);
  });

  it('finds manifests by id', () => {
    expect(findManifest('lily-leap')?.name).toBe('Lily Leap');
    expect(findManifest('gem-guild')?.name).toBe('Gem Guild');
    expect(findManifest('tessera')?.name).toBe('Tessera');
    expect(findManifest('cloudwrights')?.name).toBe('Cloudwrights');
    expect(findManifest('iron-meridian')?.name).toBe('Iron Meridian');
    expect(findManifest('nope')).toBeUndefined();
  });

  it('finds rulebooks by id', () => {
    expect(findRuleBook('lily-leap')?.sections.length).toBe(6);
    expect(findRuleBook('gem-guild')?.sections.length).toBe(6);
    expect(findRuleBook('tessera')?.sections.length).toBe(6);
    expect(findRuleBook('cloudwrights')?.sections.length).toBe(6);
    expect(findRuleBook('iron-meridian')?.sections.length).toBe(6);
    expect(findRuleBook('nope')).toBeUndefined();
  });

  it('has preview files on disk for every game that lists one', () => {
    const publicDir = join(import.meta.dirname, '../../public');
    for (const g of CATALOG) {
      const preview = findPreview(g.id);
      // A game without a recorded clip just shows a plain card.
      if (!preview) continue;
      for (const file of Object.values(preview)) expect(existsSync(join(publicDir, file)), file).toBe(true);
    }
    expect(findPreview('lily-leap')).toBeDefined();
    expect(findPreview('nope')).toBeUndefined();
  });
});
