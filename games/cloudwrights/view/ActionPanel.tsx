import { useState, type ReactNode } from 'react';
import { total, type Bag } from '@obg/components/resources';
import { enumerateLegal, type GameState, type MoveRequest, type PlayerId } from '@obg/engine';
import {
  BANK_RATE,
  BASE,
  CARDS,
  COSTS,
  GUILD_RATE,
  MARKET_SIZE,
  RESOURCES,
  cardKey,
  cloudwrights,
  handOf,
  hasCharter,
  holdLimit,
  ids,
  type Base,
  type CardKey,
  type CloudwrightsG,
  type Resource,
} from '../src';
import { Button, Counts, Dock, Stepper, Swatch, column, notice, panel, row, small } from './controls';
import { IDLE, targetsFor, type Selection } from './selection';
import { strings } from './strings.en';
import { TradePanel, seatName } from './TradePanel';

type S = GameState<CloudwrightsG>;
type Piece = 'bridge' | 'camp' | 'village';
type Drawer = 'market' | 'trade' | 'cards';

const PIECES: Piece[] = ['bridge', 'camp', 'village'];

/** What the next piece costs the player: a bridge is free after Tailwind and 1 timber once a turn with Sky Ferry. */
function costOf(view: S, p: PlayerId, piece: Piece): Bag<Resource> {
  if (piece !== 'bridge') return COSTS[piece];
  if (view.g.turn.freeBridges > 0) return {};
  return hasCharter(view, p, 'skyFerry') && !view.g.turn.ferryUsed ? { timber: 1 } : COSTS.bridge;
}

/** A card with its kind, effect and cost; `action` is its button (Buy, Play). */
function CardTile(p: { cardKey: CardKey; action?: ReactNode }) {
  const def = CARDS[p.cardKey];
  return (
    <div
      role="listitem"
      style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 148, padding: 8, borderRadius: 10, background: 'rgba(255, 255, 255, 0.08)', border: '1px solid rgba(255, 255, 255, 0.14)' }}
    >
      <span style={{ ...row, justifyContent: 'space-between' }}>
        <strong>{strings.cardNames[p.cardKey]}</strong>
        <span style={small}>{strings.kinds[def.kind]}</span>
      </span>
      <span style={{ ...small, minHeight: 32 }}>{strings.cardText[p.cardKey]}</span>
      <span style={{ ...row, justifyContent: 'space-between' }}>
        <Counts bag={def.cost} />
        {p.action}
      </span>
    </div>
  );
}

/** The four face-up cards, each with Buy (when the rules allow it). */
function Market(p: { view: S; actor: PlayerId; onMove(r: MoveRequest): void }) {
  const { view, actor, onMove } = p;
  return (
    <div role="list" aria-label={strings.marketLabel} style={{ ...row, alignItems: 'stretch' }}>
      {Array.from({ length: MARKET_SIZE }, (_, i) => {
        const card = view.table.zones[ids.slot(i)]?.entities[0];
        const key = card === undefined ? null : cardKey(view, card);
        if (card === undefined || key === null) {
          return (
            <div key={i} role="listitem" style={{ ...small, width: 148, display: 'grid', placeItems: 'center' }}>
              {strings.emptySlot}
            </div>
          );
        }
        const legal = cloudwrights.moves.buyCard.isLegal!(view, actor, { card });
        return (
          <CardTile
            key={card}
            cardKey={key}
            action={
              <Button
                kind="primary"
                label={strings.buyLabel(strings.cardNames[key], strings.bag(CARDS[key].cost))}
                title={legal === true ? undefined : legal}
                disabled={legal !== true}
                onClick={() => onMove({ move: 'buyCard', payload: { card } })}
              >
                {strings.buy}
              </Button>
            }
          />
        );
      })}
    </div>
  );
}

/** Windfall's choice: exactly 2 base resources. */
function WindfallPicker(p: { card: string; onMove(r: MoveRequest): void; onCancel(): void }) {
  const [take, setTake] = useState<Bag<Base>>({});
  const n = total(take);
  return (
    <div role="dialog" aria-label={strings.windfallTitle} style={column}>
      <strong>{strings.windfallTitle}</strong>
      <div style={row}>
        {BASE.map((r) => (
          <Stepper
            key={r}
            resource={r}
            n={take[r] ?? 0}
            max={(take[r] ?? 0) + 2 - n}
            label={(up) => (up ? strings.more : strings.less)(strings.take, strings.resources[r])}
            onChange={(k) => setTake({ ...take, [r]: k })}
          />
        ))}
      </div>
      <div style={row}>
        <Button
          kind="primary"
          disabled={n !== 2}
          onClick={() => p.onMove({ move: 'playEvent', payload: { card: p.card, take: Object.fromEntries(Object.entries(take).filter(([, k]) => k > 0)) } })}
        >
          {strings.take}
        </Button>
        <Button onClick={p.onCancel}>{strings.cancel}</Button>
      </div>
    </div>
  );
}

/** The player's cards: charters and monuments on show, events with Play. */
function Hand(p: { view: S; actor: PlayerId; onPlay(card: string, key: CardKey): void }) {
  const { view, actor } = p;
  const cards = view.table.zones[ids.cards(actor)]?.entities ?? [];
  const playable = new Set(
    enumerateLegal(cloudwrights, view, actor).flatMap(({ move, payload }) =>
      move === 'playEvent' && payload && typeof payload === 'object' && 'card' in payload && typeof payload.card === 'string' ? [payload.card] : [],
    ),
  );
  if (cards.length === 0) return <span style={small}>{strings.noCards}</span>;
  return (
    <div role="list" aria-label={strings.yourCards} style={{ ...row, alignItems: 'stretch' }}>
      {cards.map((card) => {
        const key = cardKey(view, card);
        if (key === null) return null;
        const event = CARDS[key].kind === 'event';
        return (
          <CardTile
            key={card}
            cardKey={key}
            action={
              event && (
                <Button
                  kind="primary"
                  label={strings.playLabel(strings.cardNames[key])}
                  title={view.g.turn.eventPlayed ? strings.eventUsed : undefined}
                  disabled={!playable.has(card)}
                  onClick={() => p.onPlay(card, key)}
                >
                  {strings.play}
                </Button>
              )
            }
          />
        );
      })}
    </div>
  );
}

/** Three (two with a Trade Guild) of one base resource for one of any. */
function TradingPost(p: { view: S; actor: PlayerId; onMove(r: MoveRequest): void }) {
  const { view, actor, onMove } = p;
  const hand = handOf(view, actor);
  const rate = hasCharter(view, actor, 'tradeGuild') ? GUILD_RATE : BANK_RATE;
  const [give, setGive] = useState<Base>(BASE.find((r) => (hand[r] ?? 0) >= rate) ?? 'timber');
  const [get, setGet] = useState<Resource>('gold');
  const legal = cloudwrights.moves.bankTrade.isLegal!(view, actor, { give, get });
  const pick = { font: 'inherit', borderRadius: 8, padding: '4px 6px' };
  return (
    <section aria-label={strings.postTitle} style={{ ...row, justifyContent: 'flex-start' }}>
      <strong style={{ minWidth: 110 }}>{strings.postTitle}</strong>
      <label style={row}>
        {strings.postGive}
        <select value={give} onChange={(e) => setGive(e.target.value as Base)} style={pick}>
          {BASE.map((r) => (
            <option key={r} value={r}>
              {rate} {strings.resources[r]}
            </option>
          ))}
        </select>
      </label>
      <label style={row}>
        {strings.postGet}
        <select value={get} onChange={(e) => setGet(e.target.value as Resource)} style={pick}>
          {RESOURCES.map((r) => (
            <option key={r} value={r}>
              1 {strings.resources[r]}
            </option>
          ))}
        </select>
      </label>
      <Button kind="primary" title={legal === true ? undefined : legal} disabled={legal !== true} onClick={() => onMove({ move: 'bankTrade', payload: { give, get } })}>
        {strings.postTrade(rate)}
      </Button>
    </section>
  );
}

/** Returning resources above the hold limit, then ending the turn. */
function DiscardPicker(p: { view: S; actor: PlayerId; need: number; onMove(r: MoveRequest): void; onCancel(): void }) {
  const { view, actor, need, onMove } = p;
  const hand = handOf(view, actor);
  const [back, setBack] = useState<Bag<Resource>>({});
  const n = total(back);
  return (
    <div role="dialog" aria-label={strings.discardTitle} style={column}>
      <span>{strings.discardHint(need, holdLimit(view, actor))}</span>
      <div style={row}>
        {RESOURCES.filter((r) => (hand[r] ?? 0) > 0).map((r) => {
          const left = (hand[r] ?? 0) - (back[r] ?? 0);
          return (
            <Button
              key={r}
              label={strings.returnOne(strings.resources[r], left)}
              disabled={n >= need || left <= 0}
              onClick={() => setBack({ ...back, [r]: (back[r] ?? 0) + 1 })}
            >
              <span style={{ ...row, gap: 4 }}>
                <Swatch resource={r} />
                {left}
              </span>
            </Button>
          );
        })}
      </div>
      {n > 0 && (
        <div role="list" aria-label={strings.returning} style={row}>
          {RESOURCES.flatMap((r) =>
            Array.from({ length: back[r] ?? 0 }, (_, i) => (
              <span key={`${r}:${i}`} role="listitem">
                <Button label={strings.keepOne(strings.resources[r])} onClick={() => setBack({ ...back, [r]: (back[r] ?? 0) - 1 })}>
                  <Swatch resource={r} />
                </Button>
              </span>
            )),
          )}
        </div>
      )}
      <div style={row}>
        <Button
          kind="primary"
          disabled={n !== need}
          onClick={() => onMove({ move: 'endTurn', payload: { discard: Object.fromEntries(Object.entries(back).filter(([, k]) => k > 0)) } })}
        >
          {strings.confirm}
        </Button>
        <Button onClick={p.onCancel}>{strings.cancel}</Button>
      </div>
    </div>
  );
}

/** Dice with a nudge either way (1 gold, or free once with a Crystal Lens), then Collect. */
function NudgeBar(p: { view: S; actor: PlayerId; onMove(r: MoveRequest): void }) {
  const { view, actor, onMove } = p;
  const dice = view.g.dice ?? [1, 1];
  const cost = strings.nudgeCost(hasCharter(view, actor, 'crystalLens') && !view.g.turn.lensUsed);
  const nudge = (die: 0 | 1, delta: -1 | 1) => ({
    ok: cloudwrights.moves.nudge.isLegal!(view, actor, { die, delta }) === true,
    go: () => onMove({ move: 'nudge', payload: { die, delta } }),
  });
  return (
    <div role="group" aria-label={strings.panelLabel} style={panel}>
      <span style={{ maxWidth: 260 }}>{strings.hintNudge}</span>
      {([0, 1] as const).map((i) => {
        const down = nudge(i, -1);
        const up = nudge(i, 1);
        return (
          <span key={i} style={{ ...row, gap: 4 }}>
            <Button label={strings.nudge(i, false, cost)} disabled={!down.ok} onClick={down.go}>
              −
            </Button>
            <span
              aria-label={strings.dieLabel(i, dice[i])}
              role="img"
              style={{ display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: 7, background: '#f7f1e3', color: '#2a2530', fontWeight: 700 }}
            >
              {dice[i]}
            </span>
            <Button label={strings.nudge(i, true, cost)} disabled={!up.ok} onClick={up.go}>
              +
            </Button>
          </span>
        );
      })}
      <Button kind="primary" onClick={() => onMove({ move: 'produce', payload: {} })}>
        {strings.produce}
      </Button>
    </div>
  );
}

/** Builds, cards, trading and the end of the turn: the main bar of the act phase, with one drawer open above it. */
function ActBar(p: { view: S; actor: PlayerId; onSelect(s: Selection): void; onMove(r: MoveRequest): void }) {
  const { view, actor, onSelect, onMove } = p;
  const [drawer, setDrawer] = useState<Drawer | 'discard' | { windfall: string } | null>(null);
  const hand = handOf(view, actor);
  const need = Math.max(0, total(hand) - holdLimit(view, actor));
  const held = view.table.zones[ids.cards(actor)]?.entities.length ?? 0;
  const toggle = (d: Drawer) => setDrawer(drawer === d ? null : d);
  const play = (card: string, key: CardKey) => {
    if (key === 'windfall') setDrawer({ windfall: card });
    else if (key === 'gale' || key === 'expedition') onSelect({ mode: 'event', extra: card });
    else onMove({ move: 'playEvent', payload: { card } });
  };
  return (
    <>
      {drawer === 'market' && (
        <div style={column}>
          <Market view={view} actor={actor} onMove={onMove} />
        </div>
      )}
      {drawer === 'trade' && (
        <div style={column}>
          <TradingPost view={view} actor={actor} onMove={onMove} />
          <TradePanel view={view} actor={actor} onMove={onMove} />
        </div>
      )}
      {drawer === 'cards' && (
        <div style={column}>
          <Hand view={view} actor={actor} onPlay={play} />
        </div>
      )}
      {drawer !== null && typeof drawer === 'object' && <WindfallPicker card={drawer.windfall} onMove={onMove} onCancel={() => setDrawer(null)} />}
      {drawer === 'discard' && <DiscardPicker view={view} actor={actor} need={need} onMove={onMove} onCancel={() => setDrawer(null)} />}
      <div role="group" aria-label={strings.panelLabel} style={panel}>
        {PIECES.map((piece) => {
          const cost = costOf(view, actor, piece);
          const can = targetsFor(view, actor, piece).length > 0;
          return (
            <Button
              key={piece}
              label={strings.build(strings.pieces[piece], total(cost) === 0 ? strings.free : strings.bag(cost))}
              title={can ? undefined : strings.cantBuild}
              disabled={!can}
              onClick={() => onSelect({ mode: piece })}
            >
              <span style={{ ...row, gap: 6 }}>
                {strings.pieces[piece]}
                <Counts bag={cost} />
              </span>
            </Button>
          );
        })}
        <span aria-hidden="true" style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.2)' }} />
        <Button pressed={drawer === 'market'} onClick={() => toggle('market')}>
          {strings.drawers.market}
        </Button>
        <Button pressed={drawer === 'trade'} onClick={() => toggle('trade')}>
          {strings.drawers.trade}
        </Button>
        <Button pressed={drawer === 'cards'} onClick={() => toggle('cards')}>
          {strings.cardsCount(held)}
        </Button>
        <span aria-hidden="true" style={{ width: 1, alignSelf: 'stretch', background: 'rgba(255,255,255,0.2)' }} />
        <Button kind="primary" onClick={() => (need > 0 ? setDrawer('discard') : onMove({ move: 'endTurn', payload: {} }))}>
          {strings.endTurn}
        </Button>
      </div>
    </>
  );
}

/** The controls for the phase at hand (see `ActionPanel`). */
function PhaseControls(p: { view: S; actor: PlayerId; sel: Selection; onSelect(s: Selection): void; onMove(r: MoveRequest): void }) {
  const { view, actor, sel, onSelect, onMove } = p;
  const awaiting = view.ctx.awaiting;
  const hand = handOf(view, actor);
  const status = (text: string, extra?: ReactNode) => (
    <div role="status" style={panel}>
      <span>{text}</span>
      {extra}
    </div>
  );
  const cancel = (
    <Button kind="quiet" onClick={() => onSelect(IDLE)}>
      {strings.cancel}
    </Button>
  );
  const offMap = (move: MoveRequest) => <Button onClick={() => onMove(move)}>{strings.offMap}</Button>;

  if (awaiting) {
    if (awaiting.moves.includes('answer')) return <TradePanel view={view} actor={actor} onMove={onMove} />;
    return (
      <div role="dialog" aria-label={strings.levyTitle} style={column}>
        <span>{strings.levyHint(seatName(view, view.ctx.currentPlayer))}</span>
        <div style={row}>
          {RESOURCES.filter((r) => (hand[r] ?? 0) > 0).map((r) => (
            <Button key={r} label={strings.give(strings.resources[r])} onClick={() => onMove({ move: 'levyGive', payload: { resource: r } })}>
              <span style={{ ...row, gap: 4 }}>
                <Swatch resource={r} />
                {strings.resources[r]}
              </span>
            </Button>
          ))}
        </div>
      </div>
    );
  }

  switch (view.ctx.phase) {
    case 'setup':
      return sel.mode === 'place' && sel.extra !== undefined ? status(strings.hintPlaceBridge, cancel) : status(strings.hintPlaceCamp);
    case 'roll':
      return status(
        strings.hintRoll,
        <Button kind="primary" onClick={() => onMove({ move: 'roll', payload: {} })}>
          {strings.roll}
        </Button>,
      );
    case 'nudge':
      return <NudgeBar view={view} actor={actor} onMove={onMove} />;
    case 'storm':
      return status(strings.hintStorm, view.g.storm !== null && offMap({ move: 'moveStorm', payload: { hex: null } }));
    case 'act':
      break;
    default:
      return null;
  }

  if (view.g.offer) return <TradePanel view={view} actor={actor} onMove={onMove} />;
  if (sel.mode === 'bridge' || sel.mode === 'camp' || sel.mode === 'village') return status(strings.hintBuild[sel.mode], cancel);
  if (sel.mode === 'event' && sel.extra !== undefined) {
    const key = cardKey(view, sel.extra);
    const galeOff = key === 'gale' && view.g.storm !== null && offMap({ move: 'playEvent', payload: { card: sel.extra, hex: null } });
    return status((key && strings.hintEvent[key]) ?? '', (
      <>
        {galeOff}
        {cancel}
      </>
    ));
  }
  return <ActBar view={view} actor={actor} onSelect={onSelect} onMove={onMove} />;
}

/**
 * The DOM controls for the player to act, by phase: placing the opening camps, Roll, the nudge
 * bar, the storm, and the act bar (builds, market, cards, trading, end of turn). A player answering
 * during someone else's turn gets the offer or the Levy to settle instead. `notice` (what became of
 * the player's last offer) sits above them.
 */
export function ActionPanel(p: { view: S; actor: PlayerId; sel: Selection; notice?: string; onSelect(s: Selection): void; onMove(r: MoveRequest): void }) {
  return (
    <Dock>
      {p.notice && (
        <div role="status" style={notice}>
          {p.notice}
        </div>
      )}
      <PhaseControls view={p.view} actor={p.actor} sel={p.sel} onSelect={p.onSelect} onMove={p.onMove} />
    </Dock>
  );
}
