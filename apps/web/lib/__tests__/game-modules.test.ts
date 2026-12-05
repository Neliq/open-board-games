import { describe, expect, it } from 'vitest';
import type { ComponentProps } from 'react';
import type { GameState, PlayerId, Seat } from '@obg/engine';
import type { LilyLeapG } from '@obg/lily-leap';
import type { LilyLeapOverlay } from '@obg/lily-leap/view';
import type { GameClientModule } from '../game-modules';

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
