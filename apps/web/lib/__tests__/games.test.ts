import { describe, expect, it } from 'vitest';
import { CATALOG, findManifest, findRuleBook } from '../games';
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
    expect(findManifest('nope')).toBeUndefined();
  });

  it('finds rulebooks by id', () => {
    expect(findRuleBook('lily-leap')?.sections.length).toBe(6);
    expect(findRuleBook('gem-guild')?.sections.length).toBe(6);
    expect(findRuleBook('tessera')?.sections.length).toBe(6);
    expect(findRuleBook('cloudwrights')?.sections.length).toBe(6);
    expect(findRuleBook('nope')).toBeUndefined();
  });
});
