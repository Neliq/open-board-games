import { useMemo, type CSSProperties } from 'react';
import type { GameState } from '@obg/engine';
import { isFirstTile, oriented, type ShapeId, type TesseraG } from '../src';
import { glazeOf } from './pieces';
import { IDLE, flip, ghost, pickPiece, playable, rotate, type Selection } from './selection';
import { strings } from './strings.en';

const strip: CSSProperties = {
  position: 'absolute',
  left: '50%',
  // Leaves room below for the HUD's bottom row (Rules).
  bottom: 64,
  transform: 'translateX(-50%)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 8,
  width: 'max-content',
  maxWidth: 'calc(100% - 24px)',
  padding: '8px 12px',
  borderRadius: 12,
  background: 'rgba(36, 28, 21, 0.88)',
  color: '#f5ecdc',
  font: '500 14px/1.3 system-ui, sans-serif',
  pointerEvents: 'auto',
  boxShadow: '0 6px 24px rgba(0, 0, 0, 0.35)',
};
const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center', justifyContent: 'center' };
const button: CSSProperties = { padding: '6px 12px', borderRadius: 8, border: 'none', cursor: 'pointer', font: 'inherit' };
const tiles: CSSProperties = { display: 'flex', flexWrap: 'nowrap', gap: 4, maxWidth: '100%', overflowX: 'auto', paddingBottom: 2 };
const secondary: CSSProperties = { ...button, background: '#4a3c2e', color: '#f5ecdc' };
const off: CSSProperties = { opacity: 0.4, cursor: 'default' };

/** A tile drawn as little squares, as it would lie turned `orient`. */
export function TileIcon(p: { piece: ShapeId; orient?: number; hex: string; deep: string; cell?: number }) {
  const cells = oriented(p.piece, p.orient ?? 0);
  const c = p.cell ?? 7;
  const w = Math.max(...cells.map((q) => q[0])) + 1;
  const h = Math.max(...cells.map((q) => q[1])) + 1;
  return (
    <svg aria-hidden="true" width={w * c} height={h * c} viewBox={`0 0 ${w * c} ${h * c}`} style={{ display: 'block' }}>
      {cells.map(([x, y]) => (
        <rect key={`${x},${y}`} x={x * c + 0.5} y={y * c + 0.5} width={c - 1} height={c - 1} rx={c * 0.22} fill={p.hex} stroke={p.deep} strokeWidth={0.8} />
      ))}
    </svg>
  );
}

/**
 * The current player's tray: every tile still to lay (faded when it fits nowhere), the tile in hand
 * as it is turned, and buttons to turn, flip and lay it.
 */
export function Tray(p: { view: GameState<TesseraG>; sel: Selection; onSelect(s: Selection): void; onLay(): void }) {
  const { view, sel, onSelect, onLay } = p;
  const me = view.ctx.currentPlayer;
  const glaze = glazeOf(view.ctx.players, me);
  const hand = view.g.hand[me] ?? [];
  // Keyed by value: the view is rebuilt on every store read.
  const boardKey = view.g.board.join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fits = useMemo(() => playable(view, me), [boardKey, me, hand.length]);
  const aim = ghost(view, me, sel);
  const hint = sel.piece
    ? aim && aim.problem !== true
      ? `${aim.problem[0]!.toUpperCase()}${aim.problem.slice(1)}.`
      : typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
        ? strings.hintAimTouch
        : strings.hintAim
    : isFirstTile(view.g, me)
      ? strings.hintPickFirst
      : strings.hintPick;

  return (
    <div style={strip} role="group" aria-label={strings.trayLabel}>
      <div role="status" style={{ textAlign: 'center', minHeight: 18 }}>
        {hint}
      </div>
      {/* One row: narrow screens scroll it sideways rather than stacking rows over the floor. */}
      <div style={tiles}>
        {hand.map((piece) => {
          const ok = fits.has(piece);
          const chosen = sel.piece === piece;
          return (
            <button
              key={piece}
              type="button"
              aria-label={strings.tile(strings.tileNames[piece], ok)}
              aria-pressed={chosen}
              disabled={!ok}
              onClick={() => onSelect(pickPiece(sel, piece))}
              style={{
                ...button,
                display: 'grid',
                placeItems: 'center',
                flex: '0 0 auto',
                minWidth: 44,
                minHeight: 44,
                padding: 4,
                background: chosen ? '#f5ecdc' : '#3a2e23',
                boxShadow: chosen ? `0 0 0 2px ${glaze.hex}` : 'none',
                ...(ok ? {} : off),
              }}
            >
              <TileIcon piece={piece} hex={glaze.hex} deep={glaze.deep} />
            </button>
          );
        })}
      </div>
      {sel.piece && (
        <div style={row}>
          <span style={{ display: 'grid', placeItems: 'center', minWidth: 48, minHeight: 48 }}>
            <TileIcon piece={sel.piece} orient={sel.orient} hex={glaze.hex} deep={glaze.deep} cell={9} />
          </span>
          <button type="button" style={secondary} aria-label={strings.rotateLabel} onClick={() => onSelect(rotate(sel))}>
            ⟳ {strings.rotate}
          </button>
          <button type="button" style={secondary} aria-label={strings.flipLabel} onClick={() => onSelect(flip(sel))}>
            ⇋ {strings.flip}
          </button>
          <button
            type="button"
            aria-label={strings.placeLabel}
            disabled={!aim || aim.problem !== true}
            onClick={onLay}
            style={{ ...button, background: glaze.hex, color: '#fffaf0', ...(!aim || aim.problem !== true ? off : {}) }}
          >
            {strings.place}
          </button>
          <button type="button" style={secondary} onClick={() => onSelect({ ...IDLE, orient: sel.orient })}>
            {strings.cancel}
          </button>
        </div>
      )}
    </div>
  );
}
