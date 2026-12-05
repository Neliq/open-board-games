import type { CSSProperties } from 'react';
import type { GameState, MoveRequest } from '@obg/engine';
import { GEMS, GOLD, TOKENS, gemGuild, nobleProps, paymentFor, type GemGuildG, type Token } from '../src';
import { cardOf } from './layout';
import {
  IDLE,
  cardOptions,
  chooseNoble,
  deckLevel,
  isFullTake,
  proceed,
  toggleReturn,
  tokensAfter,
  type Selection,
  type Step,
} from './selection';
import { strings } from './strings.en';
import { TOKEN_HEX } from './theme';

const strip: CSSProperties = {
  position: 'absolute',
  left: '50%',
  // Leaves room below for the HUD's bottom row (Rules).
  bottom: 64,
  transform: 'translateX(-50%)',
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  gap: 8,
  alignItems: 'center',
  width: 'max-content',
  maxWidth: 'calc(100% - 24px)',
  padding: '8px 14px',
  borderRadius: 12,
  background: 'rgba(32, 22, 14, 0.86)',
  color: '#f6ecd8',
  font: '500 14px/1.3 system-ui, sans-serif',
  pointerEvents: 'auto',
  boxShadow: '0 6px 24px rgba(0, 0, 0, 0.35)',
};
const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'center' };
const button: CSSProperties = { padding: '6px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', font: 'inherit' };
const primary: CSSProperties = { ...button, background: '#e0ac34', color: '#2a1d08' };
const secondary: CSSProperties = { ...button, background: '#4a3a2c', color: '#f6ecd8' };
const off: CSSProperties = { opacity: 0.45, cursor: 'default' };
const chip: CSSProperties = { ...button, display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', background: '#3a2c20', color: '#f6ecd8' };

function Swatch(p: { token: Token; card?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: p.card ? 12 : 16,
        height: 16,
        borderRadius: p.card ? 3 : '50%',
        background: TOKEN_HEX[p.token],
        border: '2px solid rgba(255, 246, 225, 0.7)',
        boxShadow: 'inset 0 -2px 0 rgba(0, 0, 0, 0.25)',
      }}
    />
  );
}

/** A labelled row of token counts (a cost, a payment), read out in words. */
function Counts(p: { label: string; counts: Partial<Record<Token, number>> }) {
  const shown = TOKENS.filter((t) => (p.counts[t] ?? 0) > 0);
  return (
    <span style={row}>
      <span aria-hidden="true">{p.label}</span>
      {shown.map((t) => (
        <span key={t} aria-hidden="true" style={{ ...row, gap: 3 }}>
          <Swatch token={t} />
          <span>{p.counts[t]}</span>
        </span>
      ))}
      <span className="sr-only">{strings.counts(p.label, shown.map((t) => strings.need(p.counts[t]!, strings.tokens[t])).join(', '))}</span>
    </span>
  );
}

/**
 * The DOM strip under the table for the player to move: a hint, the picked gems with Take, a
 * clicked card's Buy and Reserve, the tokens to put back past ten, and the noble to receive.
 */
export function ActionStrip(p: { view: GameState<GemGuildG>; sel: Selection; onSelect(s: Selection): void; onMove(r: MoveRequest): void }) {
  const { view, sel, onSelect, onMove } = p;
  const go = (s: Step) => {
    onSelect(s.sel);
    if (s.submit) onMove(s.submit);
  };
  const cancel = (
    <button type="button" style={secondary} onClick={() => onSelect(IDLE)}>
      {strings.cancel}
    </button>
  );

  if (sel.kind === 'idle') {
    // Passing is legal only when nothing else is; the rules decide.
    const stuck = gemGuild.moves.pass.isLegal?.(view, view.ctx.currentPlayer, {}) === true;
    return (
      <div role="status" style={strip}>
        <span>{stuck ? strings.hintStuck : strings.hintIdle}</span>
        {stuck && (
          <button type="button" style={primary} onClick={() => onMove({ move: 'pass', payload: {} })}>
            {strings.pass}
          </button>
        )}
      </div>
    );
  }

  if (sel.kind === 'gems') {
    const full = isFullTake(view, sel.gems);
    const left = GEMS.filter((g) => view.g.supply[g] > 0).length;
    return (
      <div role="status" style={strip}>
        <span role="list" aria-label={strings.pickedLabel} style={row}>
          {sel.gems.map((g, i) => (
            <span key={i} role="listitem" style={row}>
              <Swatch token={g} />
              <span>{strings.tokens[g]}</span>
            </span>
          ))}
        </span>
        <span>{full ? strings.hintTake : left < 3 ? strings.hintGemsLeft(left) : strings.hintGems}</span>
        <button
          type="button"
          style={full ? primary : { ...primary, ...off }}
          disabled={!full}
          onClick={() => go(proceed(view, { move: 'takeGems', gems: sel.gems }))}
        >
          {strings.take}
        </button>
        {cancel}
      </div>
    );
  }

  if (sel.kind === 'card') {
    const o = cardOptions(view, sel.card);
    const level = deckLevel(sel.card);
    const props = cardOf(view, sel.card);
    const hint = level !== null ? strings.deckHint(level) : props ? strings.cardHint(strings.tokens[props.bonus], props.points) : '';
    return (
      <div role="status" style={strip}>
        <span>{hint}</span>
        {/* Spelled out in the DOM: on a phone the card's own pips are small. */}
        {props && <Counts label={strings.costLabel} counts={props.cost} />}
        {props && o.buy && <Counts label={strings.payLabel} counts={paymentFor(view, view.ctx.currentPlayer, sel.card)} />}
        {level === null && !o.buy && <span>{strings.cantAfford}</span>}
        {o.buy && (
          <button type="button" style={primary} onClick={() => go(proceed(view, { move: 'buy', card: sel.card }))}>
            {strings.buy}
          </button>
        )}
        {o.reserve && (
          <button type="button" style={o.buy ? secondary : primary} onClick={() => go(proceed(view, { move: 'reserve', card: sel.card }))}>
            {view.g.supply[GOLD] > 0 ? strings.reserveGold : strings.reserve}
          </button>
        )}
        {cancel}
      </div>
    );
  }

  if (sel.kind === 'discard') {
    const held = tokensAfter(view, sel.action);
    const done = sel.returned.length === sel.need;
    return (
      <div role="dialog" aria-label={strings.discardTitle} style={{ ...strip, flexDirection: 'column' }}>
        <span>{strings.discardHint(sel.need)}</span>
        <div style={row}>
          {TOKENS.filter((t) => held[t] > 0).map((t) => {
            const left = held[t] - sel.returned.filter((x) => x === t).length;
            const can = !done && left > 0;
            return (
              <button
                key={t}
                type="button"
                aria-label={strings.putBack(strings.tokens[t], left)}
                style={can ? chip : { ...chip, ...off }}
                disabled={!can}
                onClick={() => onSelect(toggleReturn(view, sel, t))}
              >
                <Swatch token={t} />
                <span aria-hidden="true">{left}</span>
              </button>
            );
          })}
        </div>
        {sel.returned.length > 0 && (
          <div role="list" aria-label={strings.returningLabel} style={row}>
            {sel.returned.map((t, i) => (
              <span key={i} role="listitem">
                <button type="button" aria-label={strings.keep(strings.tokens[t])} style={chip} onClick={() => onSelect(toggleReturn(view, sel, t, true))}>
                  <Swatch token={t} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div style={row}>
          <button type="button" style={done ? primary : { ...primary, ...off }} disabled={!done} onClick={() => go(proceed(view, sel.action, sel.returned))}>
            {strings.confirm}
          </button>
          {cancel}
        </div>
      </div>
    );
  }

  return (
    <div role="dialog" aria-label={strings.nobleTitle} style={{ ...strip, flexDirection: 'column' }}>
      <span>{strings.nobleHint}</span>
      <div style={row}>
        {sel.options.map((id) => {
          const { need, points } = nobleProps(view, id);
          const asks = GEMS.filter((g) => (need[g] ?? 0) > 0);
          const label = strings.nobleOption(asks.map((g) => strings.need(need[g]!, strings.tokens[g])).join(', '), points);
          return (
            <button
              key={id}
              type="button"
              aria-label={label}
              style={chip}
              onClick={() => {
                const r = chooseNoble(sel, id);
                onSelect(IDLE);
                if (r) onMove(r);
              }}
            >
              {asks.map((g) => (
                <span key={g} style={row}>
                  <Swatch token={g} card />
                  <span aria-hidden="true">{need[g]}</span>
                </span>
              ))}
            </button>
          );
        })}
      </div>
      {cancel}
    </div>
  );
}
