import type { GameState, PlayerId } from '@obg/engine';
import { rolesOf, type LilyLeapG } from '../src';
import { FROG_HEX } from './Frog';
import { strings } from './strings.en';

/**
 * A player's secret frog color, read from the given view only. If the view does not expose it
 * (spectator view, another player's view) a neutral hidden state is shown instead.
 */
export function SecretCard(p: { view: GameState<LilyLeapG>; player: PlayerId }) {
  const color = rolesOf(p.view.table)[p.player];
  return (
    <div
      role="status"
      aria-label={strings.secretLabel}
      className="flex items-center gap-3 rounded-lg border bg-card px-4 py-3 text-card-foreground shadow"
    >
      {color === undefined ? (
        <span className="text-muted-foreground">{strings.secretHidden}</span>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="size-5 rounded-full border"
            style={{ backgroundColor: FROG_HEX[color] }}
          />
          <span className="text-sm text-muted-foreground">{strings.secretYours}</span>
          <span className="font-semibold">{strings.colors[color]}</span>
        </>
      )}
    </div>
  );
}
