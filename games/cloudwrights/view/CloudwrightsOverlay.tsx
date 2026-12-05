import { total } from '@obg/components/resources';
import type { GameState, PlayerId } from '@obg/engine';
import { Badge } from '@obg/ui/components/badge';
import { TurnBanner, type HudSeat } from '@obg/ui/hud';
import { RESOURCES, handOf, holdLimit, ids, piecesLeft, pointsOf, type CloudwrightsG } from '../src';
import { Swatch } from './controls';
import { strings } from './strings.en';
import { seatColor } from './theme';

type S = GameState<CloudwrightsG>;

/**
 * Every seat with its colour, points, public hand by resource, pieces left, cards and the Pathfinder
 * banner; the player whose turn it is is ringed. Phones get the hand total only.
 */
function Ledger(p: { view: S; seats: HudSeat[]; current: string; winners?: string[] }) {
  const { view, seats, current, winners } = p;
  return (
    <ul aria-label={strings.playersLabel} className="flex flex-col gap-1">
      {seats.map((seat) => {
        const color = seatColor(view.ctx.players, seat.id);
        const hand = handOf(view, seat.id);
        const held = total(hand);
        const limit = holdLimit(view, seat.id);
        const left = piecesLeft(view, seat.id);
        const cards = view.table.zones[ids.cards(seat.id)]?.entities.length ?? 0;
        const points = pointsOf(view, seat.id);
        const isCurrent = seat.id === current;
        return (
          <li
            key={seat.id}
            aria-current={isCurrent ? 'true' : undefined}
            className={`flex flex-col gap-1 rounded-md border bg-card/85 px-2 py-1 text-xs text-card-foreground sm:px-3 sm:py-1.5 sm:text-sm ${isCurrent ? 'border-primary ring-2 ring-primary' : ''}`}
          >
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full border" style={{ backgroundColor: color.hex, borderColor: color.deep }} />
              <span className="max-w-[6rem] truncate font-medium sm:max-w-none">{seat.name}</span>
              {seat.kind === 'bot' && (
                <Badge variant="secondary" className="hidden sm:inline-flex">
                  {strings.bot}
                </Badge>
              )}
              {winners?.includes(seat.id) && <Badge>{strings.winner}</Badge>}
              {view.g.banner === seat.id && (
                <span title={strings.banner} className="inline-flex items-center">
                  <span aria-hidden="true">⚑</span>
                  <span className="sr-only">{strings.banner}</span>
                </span>
              )}
              <span className="ml-auto pl-2 font-semibold tabular-nums">
                <span aria-hidden="true">
                  {strings.pointsIcon} {points}
                </span>
                <span className="sr-only">{strings.points(points)}</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span role="group" aria-label={strings.handLabel} className="hidden items-center gap-1.5 sm:flex">
                {RESOURCES.map((r) => (
                  <span key={r} className="inline-flex items-center gap-0.5 tabular-nums" style={{ opacity: (hand[r] ?? 0) > 0 ? 1 : 0.4 }}>
                    <Swatch resource={r} size={11} />
                    <span aria-hidden="true">{hand[r] ?? 0}</span>
                    <span className="sr-only">{strings.held(strings.resources[r], hand[r] ?? 0)}</span>
                  </span>
                ))}
              </span>
              <span className={`tabular-nums ${held > limit ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>
                <span aria-hidden="true">
                  {held}/{limit}
                </span>
                <span className="sr-only">{strings.handTotal(held, limit)}</span>
              </span>
              <span className="text-muted-foreground tabular-nums" title={strings.piecesLeft(left.bridge, left.camp, left.village)}>
                <span aria-hidden="true">
                  ═{left.bridge} ▲{left.camp} ⌂{left.village}
                </span>
                <span className="sr-only">{strings.piecesLeft(left.bridge, left.camp, left.village)}</span>
              </span>
              <span className="text-muted-foreground tabular-nums" title={strings.cardsHeld(cards)}>
                <span aria-hidden="true">▭{cards}</span>
                <span className="sr-only">{strings.cardsHeld(cards)}</span>
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The HUD over the table: whose turn it is, who is being waited on, and every seat's holdings. */
export function CloudwrightsOverlay(p: { view: S; seats: HudSeat[]; peekFor?: (p: PlayerId) => S }) {
  const { view, seats } = p;
  const over = view.ctx.gameover;
  const current = seats.find((s) => s.id === view.ctx.currentPlayer);
  const awaited = view.ctx.awaiting?.players[0];
  const waiting = awaited === undefined ? undefined : seats.find((s) => s.id === awaited);
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
      <div className="pointer-events-auto flex w-fit max-w-[min(100%,24rem)] flex-col gap-2">
        {!over && current && <TurnBanner name={current.name} isBot={current.kind === 'bot'} />}
        {!over && waiting && (
          <div role="status" className="w-fit rounded-full border border-sky-500/60 bg-sky-50/90 px-4 py-1 text-sm font-semibold text-sky-950 shadow-sm">
            {strings.waitingFor(waiting.name)}
          </div>
        )}
        <Ledger view={view} seats={seats} current={over ? '' : view.ctx.currentPlayer} {...(over ? { winners: over.winners } : {})} />
      </div>
      {over && (
        <div className="flex justify-center">
          <div className="pointer-events-auto rounded-lg border bg-card/95 p-3 text-card-foreground">
            <CloudwrightsReveal view={view} seats={seats} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Final standings, best first: points, where they came from, and how the win was decided. */
export function CloudwrightsReveal(p: { view: S; seats: HudSeat[] }) {
  const { view, seats } = p;
  const rows = seats
    .map((s) => {
      const mine = Object.values(view.g.buildings).filter((b) => b.owner === s.id);
      const camps = mine.filter((b) => b.kind === 'camp').length;
      const villages = mine.length - camps;
      const points = pointsOf(view, s.id);
      return { seat: s, points, camps, villages, extra: points - camps - 2 * villages };
    })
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
            <span className="tabular-nums text-muted-foreground">{strings.breakdown(r.camps, r.villages, r.extra)}</span>
          </li>
        ))}
      </ol>
      {reason && strings.reason[reason] && <p className="text-xs text-muted-foreground">{strings.reason[reason]}</p>}
    </section>
  );
}
