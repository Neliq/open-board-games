import { useState, type CSSProperties, type ReactNode } from 'react';
import { enumerateLegal, type GameState, type MoveRequest } from '@obg/engine';
import {
  CITIES,
  COLORS,
  MARKET_SIZE,
  WILD,
  colorOf,
  handCounts,
  ids,
  inZone,
  ironMeridian,
  routeOf,
  slotCard,
  stationCost,
  takeableSlots,
  ticketDone,
  ticketProps,
  tunnelPayments,
  type CardColor,
  type IronMeridianG,
  type Payment,
} from '../src';
import { buyMove, offers, IDLE, type Selection } from './selection';
import { strings } from './strings.en';
import { CARD_HEX, CARD_INK, WILD_CSS } from './theme';

type View = GameState<IronMeridianG>;

const panel: CSSProperties = {
  position: 'absolute',
  left: '50%',
  // Leaves room below for the HUD's bottom row (Rules).
  bottom: 56,
  transform: 'translateX(-50%)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 6,
  width: 'max-content',
  maxWidth: 'calc(100% - 24px)',
  padding: '8px 12px',
  borderRadius: 12,
  background: 'rgba(36, 28, 21, 0.9)',
  color: '#f5ecdc',
  font: '500 14px/1.3 system-ui, sans-serif',
  pointerEvents: 'auto',
  boxShadow: '0 6px 24px rgba(0, 0, 0, 0.35)',
};
const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'center' };
const button: CSSProperties = { padding: '6px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', font: 'inherit', background: '#4a3c2e', color: '#f5ecdc' };
const primary: CSSProperties = { ...button, background: '#c9a24a', color: '#1d1410', fontWeight: 600 };
const off: CSSProperties = { opacity: 0.4, cursor: 'default' };

const cardFace = (color: CardColor): CSSProperties => ({
  background: color === WILD ? WILD_CSS : CARD_HEX[color],
  color: CARD_INK[color],
  border: '1px solid rgba(0,0,0,0.4)',
});

/** A little train card: its colour, and a count when given. */
export function CardChip(p: { color: CardColor; n?: number; big?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{
        ...cardFace(p.color),
        display: 'inline-grid',
        placeItems: 'center',
        width: p.big ? 28 : 22,
        height: p.big ? 40 : 30,
        borderRadius: 4,
        fontWeight: 700,
        fontSize: 13,
        textShadow: p.color === WILD ? '0 1px 2px #000' : 'none',
      }}
    >
      {p.n ?? (p.color === WILD ? '★' : '')}
    </span>
  );
}

const cityName = (id: string) => CITIES[id]?.name ?? id;

/** One button per way to pay, as card chips. */
function PayButtons(p: { ways: Payment[]; total: number; onPay(w: Payment): void }) {
  return (
    <div style={row}>
      {p.ways.map((w) => {
        const n = p.total - w.wilds;
        const label = strings.pay(w.color, n, w.wilds);
        return (
          <button key={`${w.color}:${w.wilds}`} type="button" style={{ ...button, display: 'flex', gap: 3 }} aria-label={`Pay ${label}`} onClick={() => p.onPay(w)}>
            {w.color && n > 0 && <CardChip color={w.color} n={n} />}
            {w.wilds > 0 && <CardChip color={WILD} n={w.wilds} />}
          </button>
        );
      })}
    </div>
  );
}

/** The cards in hand, one chip per colour held. */
function Hand(p: { view: View }) {
  const me = p.view.ctx.currentPlayer;
  const hand = handCounts(p.view, me);
  const held = ([...COLORS, WILD] as CardColor[]).filter((c) => hand[c] > 0);
  return (
    <div role="group" aria-label={strings.handLabel} style={row}>
      {held.map((c) => (
        <span key={c} role="img" aria-label={strings.cards(hand[c], c)}>
          <CardChip color={c} n={hand[c]} />
        </span>
      ))}
    </div>
  );
}

/** The kept tickets, each marked once the player's own trains join it. */
function Tickets(p: { view: View }) {
  const me = p.view.ctx.currentPlayer;
  const kept = inZone(p.view, ids.tickets(me));
  if (kept.length === 0) return null;
  return (
    <details style={{ alignSelf: 'stretch', fontSize: 13 }}>
      <summary style={{ cursor: 'pointer' }}>
        {strings.ticketsLabel} ({kept.length})
      </summary>
      <ul aria-label={strings.ticketsLabel} style={{ margin: '4px 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: 2 }}>
        {kept.map((id) => {
          const t = ticketProps(p.view, id);
          const done = ticketDone(p.view, me, t);
          return (
            <li key={id} style={{ opacity: done ? 0.7 : 1 }}>
              {done ? '✓ ' : '◦ '}
              {strings.ticket(cityName(t.a), cityName(t.b), t.points, done)}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** Choose which offered tickets to keep (all start ticked). */
function TicketChooser(p: { view: View; onMove(r: MoveRequest): void }) {
  const me = p.view.ctx.currentPlayer;
  const offer = inZone(p.view, ids.offer(me));
  const offerKey = offer.join();
  const [picked, setPicked] = useState<{ key: string; keep: string[] }>({ key: offerKey, keep: [...offer] });
  const keep = picked.key === offerKey ? picked.keep : [...offer];
  const min = Math.min(p.view.ctx.phase === 'pick' ? 2 : 1, offer.length);
  const toggle = (id: string) => setPicked({ key: offerKey, keep: keep.includes(id) ? keep.filter((k) => k !== id) : [...keep, id] });
  return (
    <>
      <div role="status">{strings.hintPick(min)}</div>
      <div role="group" aria-label={strings.ticketsLabel} style={{ display: 'grid', gap: 4 }}>
        {offer.map((id) => {
          const t = ticketProps(p.view, id);
          return (
            <label key={id} style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" checked={keep.includes(id)} onChange={() => toggle(id)} />
              <span style={{ fontWeight: t.long ? 700 : 500 }}>
                {cityName(t.a)} – {cityName(t.b)}
              </span>
              <span style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>{t.points}</span>
            </label>
          );
        })}
      </div>
      <button
        type="button"
        disabled={keep.length < min}
        style={{ ...primary, ...(keep.length < min ? off : {}) }}
        onClick={() => p.onMove({ move: 'keepTickets', payload: { keep: offer.filter((id) => keep.includes(id)) } })}
      >
        {strings.keep(keep.length)}
      </button>
    </>
  );
}

/** What is picked on the map: the route or city, and how to pay for it. */
function Picked(p: { view: View; sel: Exclude<Selection, { kind: 'idle' }>; onSelect(s: Selection): void; onMove(r: MoveRequest): void }) {
  const { view, sel } = p;
  const { problem, ways } = offers(view, sel);
  let title: string;
  const notes: string[] = [];
  let total: number;
  if (sel.kind === 'route') {
    const r = routeOf(sel.route);
    title = strings.routeTitle(cityName(r.a), cityName(r.b), r.length, r.color);
    if (r.tunnel) notes.push(strings.tunnelNote);
    if (r.ferry > 0) notes.push(strings.ferryNote(r.ferry));
    total = r.length;
  } else {
    total = stationCost(view, view.ctx.currentPlayer);
    title = strings.stationTitle(cityName(sel.city), total);
  }
  const canBuy = view.ctx.phase === 'main';
  return (
    <div style={{ display: 'grid', gap: 4, justifyItems: 'center', paddingTop: 4, borderTop: '1px solid rgba(245,236,220,0.2)' }}>
      <div style={{ fontWeight: 600 }}>{title}</div>
      {notes.map((n) => (
        <div key={n} style={{ fontSize: 12, opacity: 0.85 }}>
          {n}
        </div>
      ))}
      {problem ? (
        <div>{strings.reason(problem)}</div>
      ) : ways.length === 0 ? (
        <div>{strings.cannotPay}</div>
      ) : (
        canBuy && <PayButtons ways={ways} total={total} onPay={(w) => p.onMove(buyMove(sel, w))} />
      )}
      <button type="button" style={button} onClick={() => p.onSelect(IDLE)}>
        {strings.cancel}
      </button>
    </div>
  );
}

/** The market and the deck: each card a button when it may be taken now. */
function Market(p: { view: View; onMove(r: MoveRequest): void }) {
  const { view } = p;
  const takeable = takeableSlots(view);
  const deck = inZone(view, ids.DECK).length;
  const blind = deck + inZone(view, ids.DISCARD).length > 0;
  return (
    <div role="group" aria-label={strings.marketLabel} style={row}>
      {Array.from({ length: MARKET_SIZE }, (_, i) => {
        const card = slotCard(view.table, i);
        if (card === undefined) return <span key={i} style={{ width: 32 }} />;
        const color = colorOf(view.table, card);
        const ok = takeable.includes(i);
        return (
          <button
            key={i}
            type="button"
            disabled={!ok}
            aria-label={strings.faceUp(strings.colors[color])}
            style={{ ...button, padding: 2, background: 'transparent', ...(ok ? {} : off) }}
            onClick={() => p.onMove({ move: 'drawCard', payload: { from: i } })}
          >
            <CardChip color={color} big />
          </button>
        );
      })}
      <button
        type="button"
        disabled={!blind}
        aria-label={strings.deckLabel(deck)}
        style={{ ...button, width: 40, height: 44, padding: 0, fontSize: 12, background: '#6b4a2b', border: '2px solid #c9a24a', ...(blind ? {} : off) }}
        onClick={() => p.onMove({ move: 'drawCard', payload: { from: 'deck' } })}
      >
        {strings.deck}
      </button>
    </div>
  );
}

/** The DOM panel for the player to move: tickets to choose, tunnel costs, or cards, routes and stations. */
export function ActionPanel(p: { view: View; sel: Selection; onSelect(s: Selection): void; onMove(r: MoveRequest): void }) {
  const { view, sel, onSelect, onMove } = p;
  const { phase, currentPlayer: me } = view.ctx;
  let body: ReactNode;
  if (phase === 'pick' || phase === 'tickets') {
    body = <TicketChooser view={view} onMove={onMove} />;
  } else if (phase === 'tunnel') {
    const t = view.g.tunnel!;
    const ways = tunnelPayments(view, me);
    body = (
      <>
        <div role="status">{strings.tunnelTitle(t.extra, t.color)}</div>
        <div style={row}>
          {Array.from(inZone(view, ids.REVEAL), (c) => (
            <CardChip key={c} color={colorOf(view.table, c)} big />
          ))}
        </div>
        <Hand view={view} />
        {ways.length > 0 ? <PayButtons ways={ways} total={t.extra} onPay={(w) => onMove({ move: 'payTunnel', payload: { wilds: w.wilds } })} /> : <div>{strings.cannotPay}</div>}
        <button type="button" style={button} onClick={() => onMove({ move: 'abandonTunnel', payload: {} })}>
          {strings.giveUp}
        </button>
      </>
    );
  } else {
    const legal = enumerateLegal(ironMeridian, view, me);
    const can = (m: string) => legal.some((x) => x.move === m);
    body = (
      <>
        <div role="status">{phase === 'draw' ? strings.hintSecond : strings.hintMain}</div>
        <div style={{ ...row, gap: 14 }}>
          <Market view={view} onMove={onMove} />
          <Hand view={view} />
          {phase === 'main' && (
            <button type="button" disabled={!can('drawTickets')} style={{ ...button, ...(can('drawTickets') ? {} : off) }} onClick={() => onMove({ move: 'drawTickets', payload: {} })}>
              {strings.drawTickets}
            </button>
          )}
          {can('pass') && (
            <button type="button" style={button} onClick={() => onMove({ move: 'pass', payload: {} })}>
              {strings.pass}
            </button>
          )}
        </div>
        {sel.kind !== 'idle' && <Picked view={view} sel={sel} onSelect={onSelect} onMove={onMove} />}
        <Tickets view={view} />
      </>
    );
  }
  return (
    <div style={panel} role="group" aria-label={strings.panelLabel}>
      {body}
    </div>
  );
}
