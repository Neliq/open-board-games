import { useState } from 'react';
import { total, type Bag } from '@obg/components/resources';
import type { GameEvent, GameState, MoveRequest, PlayerId } from '@obg/engine';
import { MAX_OFFERS, RESOURCES, cloudwrights, handOf, type CloudwrightsG, type Resource } from '../src';
import { Button, Counts, Stepper, column, row, small } from './controls';
import { strings } from './strings.en';
import { seatColor } from './theme';

type S = GameState<CloudwrightsG>;

/** How the table names a player: by their colour (the HUD shows each name with it). */
export const seatName = (view: S, p: PlayerId): string => seatColor(view.ctx.players, p).name;

/** The open offer as the table has followed it so far: who made it, who it asked, who said no. */
export interface OfferLog {
  from: PlayerId;
  to: PlayerId[];
  declined: PlayerId[];
}

/** What the offering player hears once their offer is over (only they are told). */
export interface OfferNotice {
  from: PlayerId;
  text: string;
}

/**
 * Follows the open offer through one batch of events (each awaited answer arrives in its own
 * batch). Returns the offer as followed after the batch and, if it ended in this batch, what its
 * maker should hear: that everyone it asked declined, or who they traded with. An offer its maker
 * called off themselves says nothing.
 */
export function followOffer(
  log: OfferLog | null,
  events: readonly GameEvent[],
  players: readonly PlayerId[],
): { log: OfferLog | null; notice: OfferNotice | null } {
  const name = (p: PlayerId) => seatColor(players, p).name;
  let open = log;
  let notice: OfferNotice | null = null;
  for (const e of events) {
    if (e.type === 'OfferMade' && typeof e.from === 'string' && Array.isArray(e.to)) {
      open = { from: e.from, to: e.to.filter((p): p is PlayerId => typeof p === 'string'), declined: [] };
    } else if (e.type === 'OfferAnswered' && open && e.accept === false && typeof e.player === 'string') {
      open = { ...open, declined: [...open.declined, e.player] };
    } else if (e.type === 'Traded' && typeof e.from === 'string' && typeof e.to === 'string') {
      notice = { from: e.from, text: strings.tradedWith(name(e.to)) };
      open = null;
    } else if (e.type === 'OfferClosed') {
      if (open && open.to.length > 0 && open.declined.length === open.to.length) {
        notice = { from: open.from, text: open.to.length === 1 ? strings.declined(name(open.to[0]!)) : strings.allDeclined };
      }
      open = null;
    }
  }
  return { log: open, notice };
}

/** The awaited player's answer to an offer: Accept (only when they can pay) or Decline. */
function AnswerPrompt(p: { view: S; actor: PlayerId; onMove(r: MoveRequest): void }) {
  const { view, actor, onMove } = p;
  const offer = view.g.offer!;
  const canAccept = cloudwrights.moves.answer.isLegal!(view, actor, { accept: true }) === true;
  return (
    <div role="dialog" aria-label={strings.answerTitle} style={column}>
      <span>{strings.offerText(seatName(view, offer.from), strings.bag(offer.give), strings.bag(offer.want))}</span>
      <div style={row}>
        <Counts bag={offer.give} />
        <span aria-hidden="true">⇄</span>
        <Counts bag={offer.want} />
      </div>
      {!canAccept && <span style={small}>{strings.cantAccept(strings.bag(offer.want))}</span>}
      <div style={row}>
        <Button kind="primary" disabled={!canAccept} onClick={() => onMove({ move: 'answer', payload: { accept: true } })}>
          {strings.accept}
        </Button>
        <Button onClick={() => onMove({ move: 'answer', payload: { accept: false } })}>{strings.decline}</Button>
      </div>
    </div>
  );
}

/** The offering player picks one of the players who accepted, or calls the trade off. */
function PartnerPicker(p: { view: S; onMove(r: MoveRequest): void }) {
  const { view, onMove } = p;
  const offer = view.g.offer!;
  return (
    <div role="dialog" aria-label={strings.partnerTitle} style={column}>
      <span>{strings.acceptedBy(offer.accepted.map((q) => seatName(view, q)).join(', '))}</span>
      <div style={row}>
        {offer.accepted.map((q) => (
          <Button key={q} kind="primary" onClick={() => onMove({ move: 'pickPartner', payload: { partner: q } })}>
            {strings.tradeWith(seatName(view, q))}
          </Button>
        ))}
        <Button onClick={() => onMove({ move: 'pickPartner', payload: { partner: null } })}>{strings.cancelOffer}</Button>
      </div>
    </div>
  );
}

/** Give and want steppers, a recipient (one player or everyone) and Offer, checked against the rules. */
function Composer(p: { view: S; actor: PlayerId; onMove(r: MoveRequest): void }) {
  const { view, actor, onMove } = p;
  const hand = handOf(view, actor);
  const [give, setGive] = useState<Bag<Resource>>({});
  const [want, setWant] = useState<Bag<Resource>>({});
  const [to, setTo] = useState<PlayerId | 'all'>('all');
  const set = (b: Bag<Resource>, r: Resource, n: number): Bag<Resource> => {
    const next = { ...b };
    if (n > 0) next[r] = n;
    else delete next[r];
    return next;
  };
  const payload = { give, want, to };
  const legal = cloudwrights.moves.offer.isLegal!(view, actor, payload);
  const left = MAX_OFFERS - view.g.turn.offers;
  const others = view.ctx.players.filter((q) => q !== actor);
  return (
    <section aria-label={strings.offerTitle} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <strong>{strings.offerTitle}</strong>
      <div style={{ ...row, justifyContent: 'flex-start' }}>
        <span style={{ minWidth: 70 }}>{strings.youGive}</span>
        {RESOURCES.filter((r) => (hand[r] ?? 0) > 0).map((r) => (
          <Stepper
            key={r}
            resource={r}
            n={give[r] ?? 0}
            max={hand[r] ?? 0}
            label={(up) => (up ? strings.more : strings.less)(strings.youGive, strings.resources[r])}
            onChange={(n) => setGive(set(give, r, n))}
          />
        ))}
      </div>
      <div style={{ ...row, justifyContent: 'flex-start' }}>
        <span style={{ minWidth: 70 }}>{strings.youWant}</span>
        {RESOURCES.map((r) => (
          <Stepper
            key={r}
            resource={r}
            n={want[r] ?? 0}
            max={9}
            label={(up) => (up ? strings.more : strings.less)(strings.youWant, strings.resources[r])}
            onChange={(n) => setWant(set(want, r, n))}
          />
        ))}
      </div>
      <div style={row}>
        <label style={row}>
          {strings.to}
          <select value={to} onChange={(e) => setTo(e.target.value)} style={{ font: 'inherit', borderRadius: 8, padding: '4px 6px' }}>
            <option value="all">{strings.everyone}</option>
            {others.map((q) => (
              <option key={q} value={q}>
                {seatName(view, q)}
              </option>
            ))}
          </select>
        </label>
        <Button
          kind="primary"
          disabled={legal !== true}
          onClick={() => {
            onMove({ move: 'offer', payload });
            setGive({});
            setWant({});
          }}
        >
          {strings.offer}
        </Button>
        <span style={small}>{strings.offersLeft(Math.max(0, left))}</span>
      </div>
      {legal !== true && total(give) + total(want) > 0 && <span style={small}>{legal}</span>}
    </section>
  );
}

/**
 * Player trading: for an awaited player the offer to answer; for the offering player, once others
 * have answered, the partner to pick; otherwise the composer for a new offer.
 */
export function TradePanel(p: { view: S; actor: PlayerId; onMove(r: MoveRequest): void }) {
  const { view, actor } = p;
  const offer = view.g.offer;
  if (offer && view.ctx.awaiting?.players[0] === actor) return <AnswerPrompt {...p} />;
  if (offer && !view.ctx.awaiting && offer.from === actor) return <PartnerPicker view={view} onMove={p.onMove} />;
  return <Composer {...p} />;
}
