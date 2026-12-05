import type { GameEvent, GameState, PlayerId } from '@obg/engine';
import type { NodeId } from '@obg/components/boards/graph';
import { BOARD, ids, type FrogColor, type LilyLeapG } from '../src';

export type AnimPlan =
  | { kind: 'dieLift'; color: FrogColor; duration: number }
  | { kind: 'hop'; frogs: FrogColor[]; from: NodeId; to: NodeId; baseIndex: number; duration: number }
  | { kind: 'sink'; node: NodeId; duration: number }
  | { kind: 'wash'; frogs: FrogColor[]; from: NodeId; to: NodeId; baseIndex: number; duration: number }
  | { kind: 'reroll'; values: Record<string, number>; duration: number }
  | { kind: 'celebrate'; winners: PlayerId[]; duration: number };

/** Seconds per step. A hop is one pad. */
export const DURATIONS = {
  dieLift: 0.35,
  hop: 0.32,
  sink: 0.7,
  wash: 0.5,
  reroll: 0.8,
  celebrate: 1.6,
};

const FROG_PREFIX = 'frog:';

function colorOf(entity: string): FrogColor {
  return (entity.startsWith(FROG_PREFIX) ? entity.slice(FROG_PREFIX.length) : entity) as FrogColor;
}

/** Frog stacks per pad (bottom to top), tracked through the event list. The bank never stacks. */
class Stacks {
  private readonly pads = new Map<NodeId, FrogColor[]>();

  constructor(before: GameState<LilyLeapG>) {
    for (const n of Object.keys(BOARD.nodes)) {
      if (n === BOARD.start) continue;
      const z = before.table.zones[ids.pad(n)];
      this.pads.set(n, (z?.entities ?? []).map(colorOf));
    }
  }

  height(n: NodeId): number {
    return n === BOARD.start ? 0 : (this.pads.get(n)?.length ?? 0);
  }

  remove(n: NodeId, frogs: FrogColor[]): void {
    const s = this.pads.get(n);
    if (s) this.pads.set(n, s.filter((c) => !frogs.includes(c)));
  }

  place(n: NodeId, frogs: FrogColor[]): void {
    if (n === BOARD.start) return;
    this.pads.set(n, [...(this.pads.get(n) ?? []), ...frogs]);
  }
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/**
 * Turns one move's events into animation steps, in order, from the pre-move state `before`.
 * `baseIndex` is the stack height on the destination before the group lands (the group excluded).
 * A celebration, if any, always comes last. Unknown events are ignored.
 */
export function planAnimations(before: GameState<LilyLeapG>, events: GameEvent[]): AnimPlan[] {
  const stacks = new Stacks(before);
  const out: AnimPlan[] = [];
  const tail: AnimPlan[] = [];

  for (const e of events) {
    switch (e.type) {
      case 'DieTaken':
        out.push({ kind: 'dieLift', color: str(e.color) as FrogColor, duration: DURATIONS.dieLift });
        break;
      case 'GroupMoved': {
        const frogs = strings(e.frogs).map(colorOf);
        let from = str(e.from);
        stacks.remove(from, frogs);
        for (const to of strings(e.path)) {
          out.push({ kind: 'hop', frogs, from, to, baseIndex: stacks.height(to), duration: DURATIONS.hop });
          from = to;
        }
        stacks.place(from, frogs);
        break;
      }
      case 'PadSank':
        out.push({ kind: 'sink', node: str(e.node), duration: DURATIONS.sink });
        break;
      case 'StackWashedBack': {
        const frogs = strings(e.frogs).map(colorOf);
        const from = str(e.from);
        const to = str(e.to);
        stacks.remove(from, frogs);
        out.push({ kind: 'wash', frogs, from, to, baseIndex: stacks.height(to), duration: DURATIONS.wash });
        stacks.place(to, frogs);
        break;
      }
      case 'DiceRolled': {
        const values: Record<string, number> = {};
        const raw = e.values;
        if (raw && typeof raw === 'object') {
          for (const [k, v] of Object.entries(raw)) if (typeof v === 'number') values[k] = v;
        }
        out.push({ kind: 'reroll', values, duration: DURATIONS.reroll });
        break;
      }
      case 'GameWon':
        tail.push({ kind: 'celebrate', winners: strings(e.winners), duration: DURATIONS.celebrate });
        break;
      default:
        break;
    }
  }
  return [...out, ...tail];
}
