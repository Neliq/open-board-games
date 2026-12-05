'use client';

import type { DiagramRef } from '@obg/engine';
import { RuleDiagram } from '@obg/rules/diagram';
import { GAMES } from '../lib/game-modules';

/** Loaded only in the browser (see `ClientDiagram`): binds a rulebook diagram to its game module. */
export default function DiagramInner(p: { gameId: string; diagram: DiagramRef }) {
  const mod = Object.hasOwn(GAMES, p.gameId) ? GAMES[p.gameId] : undefined;
  const scenario = mod?.scenarios[p.diagram.scenario];
  if (!mod || !scenario) return null;
  return <RuleDiagram diagram={p.diagram} def={mod.def} scenario={scenario} Scene={mod.Scene} stage={mod.stage} />;
}
