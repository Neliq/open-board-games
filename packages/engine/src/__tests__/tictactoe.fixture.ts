import { z } from 'zod';
import { addEntity, addZone, createTable, defineGame, entitiesIn, type GameState } from '../index.js';

export interface TttG {
  marks: number;
}

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function markAt(s: GameState<TttG>, cell: number): string | undefined {
  return entitiesIn(s.table, `cell:${cell}`)[0]?.owner;
}

export const ticTacToe = defineGame<TttG, { place: { cell: number } }>({
  id: 'tictactoe',
  players: { min: 2, max: 2 },
  setup() {
    const table = createTable();
    for (let i = 0; i < 9; i++) {
      addZone(table, { id: `cell:${i}`, ordered: true, visibility: 'public' });
    }
    return { table, g: { marks: 0 } };
  },
  moves: {
    place: {
      payload: z.object({ cell: z.number().int().min(0).max(8) }),
      isLegal(s, _player, { cell }) {
        return entitiesIn(s.table, `cell:${cell}`).length === 0 ? true : 'cell occupied';
      },
      enumerate(s) {
        const out: { cell: number }[] = [];
        for (let i = 0; i < 9; i++) {
          if (entitiesIn(s.table, `cell:${i}`).length === 0) out.push({ cell: i });
        }
        return out;
      },
      apply(draft, api) {
        addEntity(
          draft.table,
          { id: `mark:${draft.g.marks}`, type: 'mark', owner: api.player, props: {} },
          `cell:${api.payload.cell}`,
        );
        draft.g.marks++;
        api.emit({ type: 'Placed', cell: api.payload.cell });
        api.endTurn();
      },
    },
  },
  endIf(s) {
    for (const [a, b, c] of LINES) {
      const m = markAt(s, a!);
      if (m !== undefined && m === markAt(s, b!) && m === markAt(s, c!)) return { winners: [m] };
    }
    return s.g.marks === 9 ? { winners: [], reason: 'draw' } : undefined;
  },
});
