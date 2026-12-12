import type { GameState, PlayerId } from '@obg/engine';
import { Badge } from '@obg/ui/components/badge';
import { TurnBanner, type HudSeat } from '@obg/ui/hud';
import { ids, stationsLeft, type IronMeridianG } from '../src';
import { liveryOf } from './layout';
import { strings } from './strings.en';

const count = (view: GameState<IronMeridianG>, zone: string) => view.table.zones[zone]?.entities.length ?? 0;

/** Every seat with its livery, points, trains, cards, tickets and stations left; the player to move is ringed. */
function Ledger(p: { view: GameState<IronMeridianG>; seats: HudSeat[]; current: string; winners?: string[] }) {
  const { view, seats, current, winners } = p;
  const players = view.ctx.players;
  return (
    <ul aria-label={strings.playersLabel} className="flex flex-col gap-1">
      {seats.map((seat) => {
        const livery = liveryOf(players, seat.id);
        const points = view.g.final?.[seat.id]?.total ?? view.g.score[seat.id] ?? 0;
        const isCurrent = seat.id === current;
        return (
          <li
            key={seat.id}
            aria-current={isCurrent ? 'true' : undefined}
            className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-md border bg-card/85 px-2 py-1 text-xs text-card-foreground sm:px-3 sm:py-1.5 sm:text-sm ${isCurrent ? 'border-primary ring-2 ring-primary' : ''}`}
          >
            <span
              role="img"
              aria-label={strings.livery(livery.name)}
              className="inline-block size-3.5 shrink-0 rounded-[3px] border"
              style={{ backgroundColor: livery.hex, borderColor: livery.deep }}
            />
            <span className="max-w-[5.5rem] truncate font-medium sm:max-w-none">{seat.name}</span>
            {seat.kind === 'bot' && (
              <Badge variant="secondary" className="hidden sm:inline-flex">
                {strings.bot}
              </Badge>
            )}
            {winners?.includes(seat.id) && <Badge>{strings.winner}</Badge>}
            <span className="ml-auto pl-2 font-semibold tabular-nums">{strings.points(points)}</span>
            <span className="basis-full text-muted-foreground tabular-nums sm:basis-auto">
              {[
                strings.trains(view.g.trains[seat.id] ?? 0),
                strings.cardCount(count(view, ids.hand(seat.id))),
                strings.ticketCount(count(view, ids.tickets(seat.id))),
                strings.stations(stationsLeft(view, seat.id)),
              ].join(' · ')}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The HUD over the table: whose turn it is, the last-round warning and every seat's railway. */
export function IronMeridianOverlay(p: { view: GameState<IronMeridianG>; seats: HudSeat[]; peekFor?: (p: PlayerId) => GameState<IronMeridianG> }) {
  const { view, seats } = p;
  const over = view.ctx.gameover;
  const current = seats.find((s) => s.id === view.ctx.currentPlayer);
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
      <div className="pointer-events-auto flex w-fit max-w-[min(100%,22rem)] flex-col gap-2">
        {!over && current && <TurnBanner name={current.name} isBot={current.kind === 'bot'} />}
        {!over && view.g.finalTurns !== null && (
          <div role="status" className="rounded-full border border-amber-500/70 bg-amber-100/90 px-4 py-1 text-sm font-semibold text-amber-950 shadow-sm">
            {strings.lastRound}
          </div>
        )}
        <Ledger view={view} seats={seats} current={over ? '' : view.ctx.currentPlayer} {...(over ? { winners: over.winners } : {})} />
      </div>
      {over && (
        <div className="flex justify-center pb-12">
          <div className="pointer-events-auto rounded-lg border bg-card/95 p-3 text-card-foreground">
            <IronMeridianReveal view={view} seats={seats} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Final scores, best first: routes, tickets, stations, the longest line and the total. */
export function IronMeridianReveal(p: { view: GameState<IronMeridianG>; seats: HudSeat[] }) {
  const { view, seats } = p;
  const final = view.g.final;
  if (!final) return null;
  const rows = seats.filter((s) => final[s.id]).sort((a, b) => final[b.id]!.total - final[a.id]!.total);
  const reason = view.ctx.gameover?.reason;
  return (
    <section aria-label={strings.revealLabel} className="flex flex-col gap-2">
      <table className="text-sm tabular-nums">
        <thead>
          <tr className="text-left text-muted-foreground">
            {strings.revealHead.map((h) => (
              <th key={h} className="pr-4 font-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const f = final[s.id]!;
            return (
              <tr key={s.id}>
                <td className="pr-4 font-medium">
                  {s.name}
                  {view.ctx.gameover?.winners.includes(s.id) && <Badge className="ml-2">{strings.winner}</Badge>}
                </td>
                <td className="pr-4">{f.routes}</td>
                <td className="pr-4">
                  {f.ticketPoints} ({f.tickets.filter((t) => t.done).length}/{f.tickets.length})
                </td>
                <td className="pr-4">{f.stationPoints}</td>
                <td className="pr-4">{strings.longest(f.longest, f.longestBonus)}</td>
                <td className="font-semibold">{f.total}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {reason && strings.winReason[reason] && <p className="text-xs text-muted-foreground">{strings.winReason[reason]}</p>}
    </section>
  );
}
