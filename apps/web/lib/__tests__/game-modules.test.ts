import { describe, expect, it } from 'vitest';
import type { ComponentProps } from 'react';
import type { GameState, PlayerId, Seat } from '@obg/engine';
import { lilyLeapManifest, lilyLeapRules, type LilyLeapG } from '@obg/lily-leap';
import type { LilyLeapOverlay } from '@obg/lily-leap/view';
import { GAMES, type GameClientModule } from '../game-modules';
import { CATALOG, findRuleBook, hasTutorial } from '../games';

describe('GAMES diagram support [P3]', () => {
  const mod = GAMES[lilyLeapManifest.id]!;

  it('gives the Lily Leap module a Scene and a stage camera', () => {
    expect(mod.Scene).toBeTypeOf('function');
    expect(mod.stage.camera.position).toHaveLength(3);
    expect(mod.stage.fitWidth).toBeGreaterThan(0);
    expect(mod.stage.ground).toBe(false);
    expect(mod.stage.background).toBeTypeOf('string');
    expect(mod.stage.lighting?.key).toBe('#ffe7c2');
  });

  it('has every scenario id the rulebook references', () => {
    const ids = lilyLeapRules.sections.flatMap((s) => (s.diagrams ?? []).map((d) => d.scenario));
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(mod.scenarios[id], id).toBeDefined();
  });
});

type Slot = NonNullable<GameClientModule<LilyLeapG>['Overlay']>;

describe('GameClientModule overlay contract [P1]', () => {
  it('keeps Overlay props to { view, seats, peekFor? } and accepts the Lily Leap overlay (compile-time)', () => {
    // Fails to typecheck if either side drifts from the P1 shape.
    const props: ComponentProps<Slot> = {
      view: undefined as unknown as GameState<LilyLeapG>,
      seats: [] as Seat[],
    };
    const withPeek: ComponentProps<Slot> = { ...props, peekFor: (p: PlayerId) => (p ? props.view : props.view) };
    const accepts = (o: typeof LilyLeapOverlay): Slot => o;
    expect(accepts).toBeTypeOf('function');
    expect(Object.keys(withPeek).sort()).toEqual(['peekFor', 'seats', 'view']);
  });
});

describe('server registries agree with the client modules [T8#4]', () => {
  it('has a tutorial in GAMES exactly when the server catalog says so', () => {
    for (const g of CATALOG) expect(hasTutorial(g.id), g.id).toBe(GAMES[g.id]?.tutorial !== undefined);
  });

  it('has a client module for every cataloged game and every rulebook', () => {
    for (const g of CATALOG) {
      expect(GAMES[g.id], g.id).toBeDefined();
      if (findRuleBook(g.id)) expect(GAMES[g.id], g.id).toBeDefined();
    }
  });
});

describe('Cloudwrights module', () => {
  it('opts out of hand-offs (every hand is public)', () => {
    expect(GAMES.cloudwrights?.handoff).toBe(false);
  });
});
