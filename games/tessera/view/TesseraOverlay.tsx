import type { GameState, PlayerId } from '@obg/engine';
import { Badge } from '@obg/ui/components/badge';
import { TurnBanner, type HudSeat } from '@obg/ui/hud';
import { ALL_SET_BONUS, scoreOf, squaresOf, type TesseraG } from '../src';
import { glazeOf } from './pieces';
import { strings } from './strings.en';

/** Every seat with its glaze, points and tiles left; the player to move is ringed, players who are out fade. */
function Ledger(p: { view: GameState<TesseraG>; seats: HudSeat[]; current: string; winners?: string[] }) {
  const { view, seats, current, winners } = p;
  const players = view.ctx.players;
  return (
    <ul aria-label={strings.playersLabel} className="flex flex-col gap-1">
      {seats.map((seat) => {
        const glaze = glazeOf(players, seat.id);
        const points = scoreOf(view.g, seat.id);
        const left = view.g.hand[seat.id]?.length ?? 0;
        const out = view.g.out.includes(seat.id) && !view.ctx.gameover;
        const isCurrent = seat.id === current;
        return (
          <li
            key={seat.id}
            aria-current={isCurrent ? 'true' : undefined}
            className={`flex items-center gap-2 rounded-md border bg-card/85 px-2 py-1 text-xs text-card-foreground sm:px-3 sm:py-1.5 sm:text-sm ${isCurrent ? 'border-primary ring-2 ring-primary' : ''} ${out ? 'opacity-60' : ''}`}
          >
            <span
              role="img"
              aria-label={strings.glaze(glaze.name)}
              className="inline-block size-3.5 shrink-0 rounded-[4px] border"
              style={{ backgroundColor: glaze.hex, borderColor: glaze.deep }}
            />
            <span className="max-w-[5.5rem] truncate font-medium sm:max-w-none">{seat.name}</span>
            {seat.kind === 'bot' && (
              <Badge variant="secondary" className="hidden sm:inline-flex">
                {strings.bot}
              </Badge>
            )}
            {out && <Badge variant="outline">{strings.out}</Badge>}
            {winners?.includes(seat.id) && <Badge>{strings.winner}</Badge>}
            <span className="ml-auto pl-2 font-semibold tabular-nums">{strings.points(points)}</span>
            <span className="text-muted-foreground tabular-nums">{strings.tilesLeft(left)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** The HUD over the table: whose turn it is and every seat's score. */
export function TesseraOverlay(p: { view: GameState<TesseraG>; seats: HudSeat[]; peekFor?: (p: PlayerId) => GameState<TesseraG> }) {
  const { view, seats } = p;
  const over = view.ctx.gameover;
  const current = seats.find((s) => s.id === view.ctx.currentPlayer);
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
      <div className="pointer-events-auto flex w-fit max-w-[min(100%,22rem)] flex-col gap-2">
        {!over && current && <TurnBanner name={current.name} isBot={current.kind === 'bot'} />}
        <Ledger view={view} seats={seats} current={over ? '' : view.ctx.currentPlayer} {...(over ? { winners: over.winners } : {})} />
      </div>
      {over && (
        <div className="flex justify-center">
          <div className="pointer-events-auto rounded-lg border bg-card/95 p-3 text-card-foreground">
            <TesseraReveal view={view} seats={seats} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Final standings, best first: points, the squares behind them and any bonus, and how the win was decided. */
export function TesseraReveal(p: { view: GameState<TesseraG>; seats: HudSeat[] }) {
  const { view, seats } = p;
  const rows = seats
    .map((s) => ({ seat: s, points: scoreOf(view.g, s.id), squares: squaresOf(view.g, s.id), all: (view.g.hand[s.id]?.length ?? 1) === 0 }))
    .sort((a, b) => b.points - a.points);
  const reason = view.ctx.gameover?.reason;
  return (
    <section aria-label={strings.revealLabel} className="flex flex-col gap-2">
      <ol className="grid grid-cols-[auto_auto_auto] gap-x-4 gap-y-1 text-sm">
        {rows.map((r) => (
          <li key={r.seat.id} className="contents">
            <span className="font-medium">
              {r.seat.name}
              {view.ctx.gameover?.winners.includes(r.seat.id) && <Badge className="ml-2">{strings.winner}</Badge>}
            </span>
            <span className="tabular-nums">{strings.points(r.points)}</span>
            <span className="tabular-nums text-muted-foreground">
              {strings.squares(r.squares)}
              {r.all ? `, ${strings.bonus(ALL_SET_BONUS)}` : ''}
            </span>
          </li>
        ))}
      </ol>
      {reason && strings.reason[reason] && <p className="text-xs text-muted-foreground">{strings.reason[reason]}</p>}
    </section>
  );
}
