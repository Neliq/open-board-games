import type { Entity, GameState, PlayerId } from '@obg/engine';
import { dieValue, type DieProps } from '@obg/components/dice';
import { faceLabel } from '@obg/components/dice/faces';
import { PeekButton, PlayerPanel, TurnBanner, type HudSeat } from '@obg/ui/hud';
import { FROG_COLORS, ids, rolesOf, type FrogColor, type LilyLeapG } from '../src';
import { FROG_HEX } from './Frog';
import { SecretCard } from './SecretCard';
import { strings } from './strings.en';

interface PoolDie {
  color: FrogColor;
  value: number;
}

/** Dice still in the pool, in canonical color order, read from the view. */
function poolDice(view: GameState<LilyLeapG>): PoolDie[] {
  const inPool = new Set(view.table.zones[ids.POOL]?.entities ?? []);
  return FROG_COLORS.flatMap((color) => {
    const die = view.table.entities[ids.die(color)] as Entity<DieProps> | undefined;
    return die && inPool.has(die.id) ? [{ color, value: dieValue(die) }] : [];
  });
}

export function LilyLeapOverlay(p: {
  view: GameState<LilyLeapG>;
  seats: HudSeat[];
  peekFor?: (p: PlayerId) => GameState<LilyLeapG>;
}) {
  const { view, seats, peekFor } = p;
  const over = view.ctx.gameover;
  const currentId = view.ctx.currentPlayer;
  const current = seats.find((s) => s.id === currentId);
  // Whose secret Peek shows: the current human, or (during a bot's turn) the sole human at the
  // table. The host decides whether Peek is offered at all by passing `peekFor`.
  const humans = seats.filter((s) => s.kind === 'human');
  const peeker = current?.kind === 'human' ? current : humans.length === 1 ? humans[0] : undefined;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex flex-col gap-2">
          {!over && current && <TurnBanner name={current.name} isBot={current.kind === 'bot'} />}
          <PlayerPanel seats={seats} current={over ? '' : currentId} winners={over?.winners} />
        </div>
        <ul
          aria-label={strings.poolLabel}
          className="pointer-events-auto flex gap-2 rounded-lg border bg-card/90 p-2 text-card-foreground"
        >
          {poolDice(view).map((d) => (
            <li key={d.color} className="flex items-center gap-1.5 text-sm">
              <span
                aria-hidden="true"
                className="size-3 rounded-full border"
                style={{ backgroundColor: FROG_HEX[d.color] }}
              />
              <span className="sr-only">{strings.colors[d.color]}</span>
              <span className="font-semibold tabular-nums">{faceLabel(d.value)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-end justify-center">
        {over ? (
          <div className="pointer-events-auto rounded-lg border bg-card/95 p-3 text-card-foreground">
            <LilyLeapReveal view={view} seats={seats} />
          </div>
        ) : (
          peekFor &&
          peeker && (
            <div className="pointer-events-auto">
              <PeekButton renderSecret={() => <SecretCard view={peekFor(peeker.id)} player={peeker.id} />} />
            </div>
          )
        )}
      </div>
    </div>
  );
}

/** Seat name → frog color grid, read from the given view (only complete in the game-over view). */
export function LilyLeapReveal(p: { view: GameState<LilyLeapG>; seats: HudSeat[] }) {
  const roles = rolesOf(p.view.table);
  return (
    <section aria-label={strings.revealLabel}>
      <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1">
        {p.seats.map((seat) => {
          const color = roles[seat.id];
          return (
            <div key={seat.id} className="contents">
              <dt className="text-sm">{strings.revealPlayer(seat.name)}</dt>
              <dd className="text-sm font-semibold">{color ? strings.colors[color] : strings.secretHidden}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
