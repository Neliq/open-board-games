import { enumerateLegal, type GameState, type MoveRequest, type PlayerId } from '@obg/engine';
import { cloudwrights, type CloudwrightsG } from '../src';

/**
 * What the player is picking on the table: an opening camp then its bridge (`place`), a spot to
 * build on, the storm's tile, or the tile of an event (Gale, Expedition).
 */
export type Mode = 'idle' | 'place' | 'bridge' | 'camp' | 'village' | 'storm' | 'event';

export interface Selection {
  mode: Mode;
  /** `place`: the corner already picked for the camp. `event`: the card being played. */
  extra?: string;
}

export const IDLE: Selection = { mode: 'idle' };

/**
 * The ids the table lights up for `mode`: edges for bridges, corners for camps and villages, tiles
 * for the storm and events; for `place`, corners until one is picked (`extra`), then its edges.
 * Read from `enumerateLegal`, so the highlights never disagree with the rules.
 */
export function targetsFor(view: GameState<CloudwrightsG>, actor: PlayerId, mode: Mode, extra?: string): string[] {
  if (mode === 'idle') return [];
  const legal = enumerateLegal(cloudwrights, view, actor);
  const of = (move: string, keep: (p: Record<string, unknown>) => boolean, take: (p: Record<string, unknown>) => unknown) => [
    ...new Set(
      legal.flatMap((m) => {
        const p = m.payload as Record<string, unknown>;
        const v = take(p);
        return m.move === move && keep(p) && typeof v === 'string' ? [v] : [];
      }),
    ),
  ];
  switch (mode) {
    case 'bridge':
    case 'camp':
    case 'village':
      return of('build', (p) => p['kind'] === mode, (p) => p['at']);
    case 'storm':
      return of('moveStorm', () => true, (p) => p['hex']);
    case 'event':
      return of('playEvent', (p) => p['card'] === extra, (p) => p['hex']);
    case 'place':
      return extra === undefined ? of('place', () => true, (p) => p['corner']) : of('place', (p) => p['corner'] === extra, (p) => p['edge']);
  }
}

/** The move a click on `target` makes in `mode` (`extra` as in `Selection`). */
export function moveFor(mode: Mode, target: string, extra?: string): MoveRequest {
  switch (mode) {
    case 'bridge':
    case 'camp':
    case 'village':
      return { move: 'build', payload: { kind: mode, at: target } };
    case 'storm':
      return { move: 'moveStorm', payload: { hex: target } };
    case 'event':
      return { move: 'playEvent', payload: { card: extra, hex: target } };
    case 'place':
      return { move: 'place', payload: { corner: extra, edge: target } };
    case 'idle':
      throw new Error('nothing to pick while idle');
  }
}

/**
 * The selection the table works with: the opening asks for placements and a double for the storm,
 * whatever was chosen before; elsewhere the player's own choice.
 */
export function effective(view: GameState<CloudwrightsG>, sel: Selection): Selection {
  if (view.ctx.awaiting) return IDLE;
  if (view.ctx.phase === 'setup') return sel.mode === 'place' ? sel : { mode: 'place' };
  if (view.ctx.phase === 'storm') return { mode: 'storm' };
  return view.ctx.phase === 'act' && sel.mode !== 'place' && sel.mode !== 'storm' ? sel : IDLE;
}

/** Splits highlight ids into what the table glows: corners (`c:`), edges (`e:`) and tiles (a hex key, or `island:<hex>`). */
export function sceneHighlights(list: readonly string[] | undefined): { corners: string[]; edges: string[]; tiles: string[] } {
  const out = { corners: [] as string[], edges: [] as string[], tiles: [] as string[] };
  for (const id of list ?? []) {
    if (id.startsWith('c:')) out.corners.push(id);
    else if (id.startsWith('e:')) out.edges.push(id);
    else if (id.startsWith('island:')) out.tiles.push(id.slice('island:'.length));
    else if (/^-?\d+,-?\d+$/.test(id)) out.tiles.push(id);
  }
  return out;
}
