import type { CSSProperties, ReactNode } from 'react';
import type { Bag } from '@obg/components/resources';
import { RESOURCES, type Resource } from '../src';
import { strings } from './strings.en';
import { RESOURCE_HEX } from './theme';

// Shared look of the DOM controls under the table: a deep sky-blue glass panel with warm buttons.
export const panel: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'center',
  alignItems: 'center',
  gap: 8,
  padding: '8px 14px',
  borderRadius: 14,
  background: 'rgba(22, 36, 64, 0.88)',
  color: '#f1f5ff',
  font: '500 14px/1.3 system-ui, sans-serif',
  boxShadow: '0 6px 24px rgba(8, 18, 40, 0.35)',
  pointerEvents: 'auto',
};
export const column: CSSProperties = { ...panel, flexDirection: 'column', alignItems: 'stretch' };
export const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', justifyContent: 'center' };
const button: CSSProperties = { padding: '6px 12px', borderRadius: 9, border: 'none', cursor: 'pointer', font: 'inherit' };
export const primary: CSSProperties = { ...button, background: '#f3c24f', color: '#2a1f07', fontWeight: 600 };
export const secondary: CSSProperties = { ...button, background: '#2f4a7a', color: '#f1f5ff' };
export const quiet: CSSProperties = { ...button, background: 'transparent', color: '#c9d6f2', textDecoration: 'underline' };
export const off: CSSProperties = { opacity: 0.45, cursor: 'default' };
export const small: CSSProperties = { fontSize: 12, color: '#c9d6f2' };
/** A short outcome (an offer declined, a trade made): a bright pill above the panel. */
export const notice: CSSProperties = { ...panel, background: 'rgba(255, 247, 222, 0.96)', color: '#2a1f07', fontWeight: 600, padding: '6px 16px', borderRadius: 999 };

/** A button that fades when disabled. */
export function Button(p: {
  kind?: 'primary' | 'secondary' | 'quiet';
  label?: string;
  title?: string;
  disabled?: boolean;
  pressed?: boolean;
  onClick(): void;
  children: ReactNode;
}) {
  const look = p.kind === 'primary' ? primary : p.kind === 'quiet' ? quiet : secondary;
  return (
    <button
      type="button"
      aria-label={p.label}
      aria-pressed={p.pressed}
      title={p.title}
      disabled={p.disabled}
      style={{ ...look, ...(p.pressed ? { boxShadow: 'inset 0 0 0 2px #f3c24f' } : {}), ...(p.disabled ? off : {}) }}
      onClick={p.onClick}
    >
      {p.children}
    </button>
  );
}

/** Each resource's chip shape, so they tell apart without colour: a plank, an ear of grain, a block, a crystal, a coin. */
const SHAPES: Record<Resource, { w: number; radius: number | string; turn?: string }> = {
  timber: { w: 1, radius: 3 },
  grain: { w: 0.62, radius: 999 },
  stone: { w: 1, radius: 1 },
  crystal: { w: 1, radius: 3, turn: 'rotate(45deg) scale(0.8)' },
  gold: { w: 1, radius: '50%' },
};

/** A resource's chip. */
export function Swatch(p: { resource: Resource; size?: number }) {
  const s = p.size ?? 14;
  const shape = SHAPES[p.resource];
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: Math.round(s * shape.w),
        height: s,
        borderRadius: shape.radius,
        transform: shape.turn,
        background: RESOURCE_HEX[p.resource],
        border: '2px solid rgba(255, 255, 255, 0.75)',
        boxShadow: 'inset 0 -2px 0 rgba(0, 0, 0, 0.25)',
        flexShrink: 0,
      }}
    />
  );
}

/** Resource counts as chips (a cost, a trade side); read out in words. */
export function Counts(p: { bag: Bag<Resource>; empty?: string }) {
  const shown = RESOURCES.filter((r) => (p.bag[r] ?? 0) > 0);
  if (shown.length === 0) return <span>{p.empty ?? strings.free}</span>;
  return (
    <span style={{ ...row, gap: 4 }}>
      {shown.map((r) => (
        <span key={r} aria-hidden="true" style={{ ...row, gap: 2 }}>
          <Swatch resource={r} />
          <span>{p.bag[r]}</span>
        </span>
      ))}
      <span className="sr-only">{strings.bag(p.bag)}</span>
    </span>
  );
}

/** − n + for one resource; `label(up)` names each button for screen readers and tests. */
export function Stepper(p: { resource: Resource; n: number; max: number; label(up: boolean): string; onChange(n: number): void }) {
  const { resource, n, max } = p;
  return (
    <span style={{ ...row, gap: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 9, padding: '2px 6px' }}>
      <Swatch resource={resource} />
      <Button label={p.label(false)} disabled={n <= 0} onClick={() => p.onChange(n - 1)}>
        −
      </Button>
      <span style={{ minWidth: 14, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{n}</span>
      <Button label={p.label(true)} disabled={n >= max} onClick={() => p.onChange(n + 1)}>
        +
      </Button>
    </span>
  );
}

/** Where the panels sit: centred above the HUD's bottom row, the newest (drawer) on top. */
export function Dock(p: { children: ReactNode }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        bottom: 64,
        transform: 'translateX(-50%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        width: 'max-content',
        maxWidth: 'calc(100% - 24px)',
        pointerEvents: 'none',
      }}
    >
      {p.children}
    </div>
  );
}
