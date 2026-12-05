import { EngineError } from '@obg/engine';
import type { GameState, PlayerId, Scenario } from '@obg/engine';
import type { ShapeId } from './shapes';
import type { PlacePayload, TesseraG } from './state';

export const SCENARIO_PLAYERS = ['p0', 'p1'] as const;

export interface Arrangement {
  /** The board row by row: `.` bare, `a` the first seat's, `b` the second's. */
  rows?: string[];
  /** Tiles still in each tray. */
  hand?: Partial<Record<PlayerId, ShapeId[]>>;
  out?: PlayerId[];
  /** Whose turn it is. */
  current?: PlayerId;
}

const OWNERS: Record<string, PlayerId | null> = { '.': null, a: 'p0', b: 'p1' };

/** Rearranges a freshly set-up two-player Tessera state (call from a Scenario `setup`). */
export function arrange(draft: GameState<TesseraG>, a: Arrangement): void {
  const { g } = draft;
  if (a.rows) {
    if (a.rows.length !== g.size || a.rows.some((r) => r.length !== g.size)) throw new EngineError(`rows must be ${g.size} × ${g.size}`);
    g.board = a.rows.flatMap((r) =>
      [...r].map((ch) => {
        if (!(ch in OWNERS)) throw new EngineError(`Unknown square: ${ch}`);
        return OWNERS[ch]!;
      }),
    );
  }
  for (const [p, hand] of Object.entries(a.hand ?? {})) g.hand[p] = [...hand!];
  if (a.out) g.out = [...a.out];
  if (a.current !== undefined) {
    if (!draft.ctx.players.includes(a.current)) throw new EngineError(`Unknown player: ${a.current}`);
    draft.ctx.currentPlayer = a.current;
  }
}

export type TesseraScenarioId = 'setup' | 'first-tiles' | 'corners' | 'blocked' | 'end';

const players = [...SCENARIO_PLAYERS];

const sc = (id: TesseraScenarioId, a: Arrangement, script: Scenario<TesseraG>['script'] = []): Scenario<TesseraG> => ({
  id,
  players,
  setup: (draft) => arrange(draft, { current: 'p0', ...a }),
  script,
});

const place = (player: PlayerId, payload: PlacePayload) => ({ player, move: 'place', payload });

/** Late in a two-player game between two bots: the second seat's last tile left it no opening. */
const LATE_ROWS = [
  'a.bbaaaaa.....',
  'aab.bbb..aaaa.',
  '.aa.abaaa.b.a.',
  '...aaab.aabb.a',
  '.aa.a..b.bb.aa',
  '..a..aabba..aa',
  '.aa.aa.b.aaab.',
  'a..a.a.b.abbb.',
  'aa.abbbaa.b..b',
  'a.aa..bbab.bbb',
  '.a.a.b..bbb..b',
  '.abbbb...b.bb.',
  '.aaa..b.b.b.bb',
  '....bbb.bbb..b',
];
const LATE_HAND: Record<PlayerId, ShapeId[]> = {
  p0: ['mono', 'duo', 'tri-i', 'tet-i', 'tet-l', 'tet-s', 'tet-o', 'pen-z'],
  p1: ['duo', 'tri-i', 'tet-i', 'tet-s', 'tet-o', 'pen-i', 'pen-p', 'pen-v'],
};
/** The same game two tiles later: only the first seat's single square can still go down. */
const FINAL_ROWS = LATE_ROWS.map((r, y) => (y === 10 ? '.a.a.baabbb..b' : y === 11 ? '.abbbbaa.b.bb.' : r));

export const tesseraScenarios: Record<TesseraScenarioId, Scenario<TesseraG>> = {
  // A bare two-player court: 14 squares a side, the first seat's corner top left, the second's bottom right.
  setup: sc('setup', {}),
  // Each first tile covers its own corner.
  'first-tiles': sc('first-tiles', {}, [
    place('p0', { piece: 'pen-v', orient: 0, x: 0, y: 0 }),
    place('p1', { piece: 'pen-v', orient: 2, x: 11, y: 11 }),
  ]),
  // Later tiles meet their own colour only at a corner: a T from each player.
  corners: sc(
    'corners',
    {
      rows: [
        'a.............',
        'a.............',
        'aaa...........',
        ...Array<string>(8).fill('..............'),
        '...........bbb',
        '.............b',
        '.............b',
      ],
      hand: {
        p0: ['mono', 'duo', 'tri-i', 'tri-v', 'tet-i', 'tet-l', 'tet-t', 'tet-s', 'tet-o', 'pen-f', 'pen-i', 'pen-l', 'pen-n', 'pen-p', 'pen-t', 'pen-u', 'pen-w', 'pen-x', 'pen-y', 'pen-z'],
        p1: ['mono', 'duo', 'tri-i', 'tri-v', 'tet-i', 'tet-l', 'tet-t', 'tet-s', 'tet-o', 'pen-f', 'pen-i', 'pen-l', 'pen-n', 'pen-p', 'pen-t', 'pen-u', 'pen-w', 'pen-x', 'pen-y', 'pen-z'],
      },
    },
    [place('p0', { piece: 'tet-t', orient: 0, x: 3, y: 3 }), place('p1', { piece: 'tet-t', orient: 2, x: 8, y: 9 })],
  ),
  // The first seat sets a square block. The second seat has no room left anywhere, so it is out,
  // and the turn comes straight back.
  blocked: sc('blocked', { rows: LATE_ROWS, hand: LATE_HAND }, [place('p0', { piece: 'tet-o', orient: 0, x: 6, y: 10 })]),
  // The first seat sets its last possible tile; nobody can set another, and the scores are counted.
  end: sc(
    'end',
    { rows: FINAL_ROWS, hand: { ...LATE_HAND, p0: LATE_HAND.p0!.filter((s) => s !== 'tet-o') }, out: ['p1'] },
    [place('p0', { piece: 'mono', orient: 0, x: 0, y: 13 })],
  ),
};
