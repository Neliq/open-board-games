import { createContext, useContext } from 'react';
import type { GraphBoard } from '@obg/components/boards/graph';
import type { TableLighting } from '@obg/renderer';
import { LILY_LEAP_MAPS, boardFor, type LilyLeapMapId } from '../src';

/** How a map looks: the island's palette, the light, and which scenery grows on it. */
export interface MapTheme {
  /** Page colour behind the sea. */
  background: string;
  lighting: TableLighting;
  island: {
    grassTop: string;
    sandSide: string;
    earthSide: string;
    baseSide: string;
    bed: string;
    seaDeep: string;
    seaGlow: string;
    seaFoam: string;
    riverDeep: string;
    riverGlow: string;
    foam: string;
  };
  /** Pines, or cherry trees in bloom. */
  trees: 'pine' | 'cherry';
  /** A red shrine gate on the far bank. */
  torii: boolean;
  /** Drifting petals: their colours and how many float over the river. */
  petals: { colors: readonly string[]; count: number };
}

export const THEMES: Record<LilyLeapMapId, MapTheme> = {
  river: {
    background: '#0f2a2d',
    lighting: { key: '#ffe7c2', sky: '#fff4dc', ground: '#2a4a44' },
    island: {
      grassTop: '#78b84a',
      sandSide: '#d2b27a',
      earthSide: '#8a5e3b',
      baseSide: '#4f3825',
      bed: '#1d5a57',
      seaDeep: '#0e4f55',
      seaGlow: '#17696d',
      seaFoam: '#2a8f8c',
      riverDeep: '#1fa6a4',
      riverGlow: '#5fdccf',
      foam: '#e9fffb',
    },
    trees: 'pine',
    torii: false,
    petals: { colors: ['#f6b4cc'], count: 14 },
  },
  // A spring evening: rosy light, a dusky violet sea and blossom drifting everywhere.
  sakura: {
    background: '#22192e',
    lighting: { key: '#ffdce8', sky: '#ffeef5', ground: '#3b2c48' },
    island: {
      grassTop: '#8cc35f',
      sandSide: '#e2c39c',
      earthSide: '#8e5f45',
      baseSide: '#4e3530',
      bed: '#2a5368',
      seaDeep: '#1c3a5a',
      seaGlow: '#2d5f86',
      seaFoam: '#4f86a8',
      riverDeep: '#3fb0c4',
      riverGlow: '#a6ecf2',
      foam: '#fff2f7',
    },
    trees: 'cherry',
    torii: true,
    petals: { colors: ['#ffc4d8', '#f7a6c4', '#ffe1ec'], count: 40 },
  },
};

/** The map a scene is drawn for. */
export interface LilyMap {
  id: LilyLeapMapId;
  board: GraphBoard;
  theme: MapTheme;
}

const MAPS = Object.fromEntries(
  LILY_LEAP_MAPS.map(({ id }) => [id, { id, board: boardFor(id), theme: THEMES[id] }]),
) as Record<LilyLeapMapId, LilyMap>;

/** The map of a match (`ctx.map`; the default map when absent). */
export function mapFor(id: string | undefined): LilyMap {
  const key = id ?? LILY_LEAP_MAPS[0].id;
  boardFor(key); // throws on an unknown map
  return MAPS[key as LilyLeapMapId];
}

export const MapContext = createContext<LilyMap>(MAPS.river);

export function useLilyMap(): LilyMap {
  return useContext(MapContext);
}
