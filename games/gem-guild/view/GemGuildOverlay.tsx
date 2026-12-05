import type { GameState, PlayerId } from '@obg/engine';
import { Badge } from '@obg/ui/components/badge';
import { TurnBanner, type HudSeat } from '@obg/ui/hud';
import { GEMS, TOKEN_LIMIT, TOKENS, bonusesOf, ids, prestigeOf, tokenCount, type GemGuildG, type Token } from '../src';
import { strings } from './strings.en';
import { TOKEN_HEX } from './theme';

const count = (view: GameState<GemGuildG>, zone: string) => view.table.zones[zone]?.entities.length ?? 0;

/** A coloured chip (token) or little card (bonus) with its count; zero counts fade back. */
function Pip(p: { token: Token; n: number; card?: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-px tabular-nums sm:gap-0.5" style={{ opacity: p.n > 0 ? 1 : 0.4 }}>
      <span
        aria-hidden="true"
        className={p.card ? 'inline-block h-3 w-2 rounded-[2px] border sm:h-3.5 sm:w-2.5 sm:rounded-[3px]' : 'inline-block size-3 rounded-full border'}
        style={{ backgroundColor: TOKEN_HEX[p.token], borderColor: 'rgba(0,0,0,0.35)' }}
      />
      <span aria-hidden="true" className="text-xs font-semibold">
        {p.n}
      </span>
      <span className="sr-only">{p.label}</span>
    </span>
  );
}

/**
 * Every seat with its prestige, bonuses, tokens, reserved cards and nobles; the player to move is
 * ringed. Phones get one short line per seat (it must stay clear of the table and the graphics
 * toggle); wider screens two, with every token colour.
 */
function Ledger(p: { view: GameState<GemGuildG>; seats: HudSeat[]; current: string; winners?: string[] }) {
  const { view, seats, current, winners } = p;
  return (
    <ul aria-label={strings.playersLabel} className="flex flex-col gap-1">
      {seats.map((seat) => {
        const bonus = bonusesOf(view, seat.id);
        const tokens = view.g.tokens[seat.id];
        const prestige = prestigeOf(view, seat.id);
        const held = tokenCount(view, seat.id);
        const reserved = count(view, ids.reserve(seat.id));
        const nobles = count(view, ids.noblesOf(seat.id));
        const isCurrent = seat.id === current;
        return (
          <li
            key={seat.id}
            aria-current={isCurrent ? 'true' : undefined}
            className={`flex items-center gap-1.5 rounded-md border bg-card/85 px-2 py-1 text-xs text-card-foreground sm:flex-col sm:items-stretch sm:gap-1 sm:px-3 sm:py-1.5 sm:text-sm ${isCurrent ? 'border-primary ring-2 ring-primary' : ''}`}
          >
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="max-w-[4.5rem] truncate font-medium sm:max-w-none">{seat.name}</span>
              {seat.kind === 'bot' && (
                <Badge variant="secondary" className="hidden sm:inline-flex">
                  {strings.bot}
                </Badge>
              )}
              {winners?.includes(seat.id) && <Badge>{strings.winner}</Badge>}
              <span className="font-semibold tabular-nums sm:ml-auto">
                <span aria-hidden="true">
                  {strings.prestigeIcon} {prestige}
                </span>
                <span className="sr-only">{strings.prestige(prestige)}</span>
              </span>
            </div>
            <div className="flex items-center gap-1.5 sm:flex-wrap sm:gap-x-2.5 sm:gap-y-1">
              <span role="group" aria-label={strings.bonusesLabel} className="flex items-center gap-0.5 sm:gap-1">
                {GEMS.map((g) => (
                  <Pip key={g} token={g} n={bonus[g]} card label={strings.bonus(strings.tokens[g], bonus[g])} />
                ))}
              </span>
              {/* Phones keep the token total only; wider screens list every colour. */}
              <span role="group" aria-label={strings.tokensLabel} className="hidden items-center gap-1 sm:flex">
                {TOKENS.map((t) => (
                  <Pip key={t} token={t} n={tokens?.[t] ?? 0} label={strings.token(strings.tokens[t], tokens?.[t] ?? 0)} />
                ))}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                <span aria-hidden="true">
                  {held}/{TOKEN_LIMIT}
                </span>
                <span className="sr-only">{strings.tokenTotal(held, TOKEN_LIMIT)}</span>
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground tabular-nums">
                <span aria-hidden="true" className="inline-block h-3 w-2 rounded-[2px] border border-current" />
                <span aria-hidden="true">{reserved}</span>
                <span className="sr-only">{strings.reserved(reserved)}</span>
              </span>
              {nobles > 0 && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  <span aria-hidden="true">
                    {strings.nobleIcon}
                    {nobles}
                  </span>
                  <span className="sr-only">{strings.nobles(nobles)}</span>
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The HUD over the table: whose turn it is, the last-round warning and every seat's holdings. */
export function GemGuildOverlay(p: { view: GameState<GemGuildG>; seats: HudSeat[]; peekFor?: (p: PlayerId) => GameState<GemGuildG> }) {
  const { view, seats } = p;
  const over = view.ctx.gameover;
  const current = seats.find((s) => s.id === view.ctx.currentPlayer);
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
      <div className="pointer-events-auto flex w-fit max-w-[min(100%,24rem)] flex-col gap-2">
        {!over && current && <TurnBanner name={current.name} isBot={current.kind === 'bot'} />}
        {!over && view.g.lastRound && (
          <div role="status" className="rounded-full border border-amber-500/70 bg-amber-100/90 px-4 py-1 text-sm font-semibold text-amber-950 shadow-sm">
            {strings.lastRound}
          </div>
        )}
        <Ledger view={view} seats={seats} current={over ? '' : view.ctx.currentPlayer} {...(over ? { winners: over.winners } : {})} />
      </div>
      {over && (
        <div className="flex justify-center">
          <div className="pointer-events-auto rounded-lg border bg-card/95 p-3 text-card-foreground">
            <GemGuildReveal view={view} seats={seats} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Final standings, best first: prestige, then cards bought (fewer is better), and how the win was decided. */
export function GemGuildReveal(p: { view: GameState<GemGuildG>; seats: HudSeat[] }) {
  const { view, seats } = p;
  const rows = seats
    .map((s) => ({ seat: s, prestige: prestigeOf(view, s.id), cards: count(view, ids.tableau(s.id)) }))
    .sort((a, b) => b.prestige - a.prestige || a.cards - b.cards);
  const reason = view.ctx.gameover?.reason;
  return (
    <section aria-label={strings.revealLabel} className="flex flex-col gap-2">
      <ol className="grid grid-cols-[auto_auto_auto] gap-x-4 gap-y-1 text-sm">
        {rows.map((r) => (
          <li key={r.seat.id} className="contents">
            <span className="font-medium">
              {r.seat.name}
              {view.ctx.gameover?.winners.includes(r.seat.id) && (
                <Badge className="ml-2">{strings.winner}</Badge>
              )}
            </span>
            <span className="tabular-nums">{strings.prestige(r.prestige)}</span>
            <span className="tabular-nums text-muted-foreground">{strings.cards(r.cards)}</span>
          </li>
        ))}
      </ol>
      {reason && strings.reason[reason] && <p className="text-xs text-muted-foreground">{strings.reason[reason]}</p>}
    </section>
  );
}
