import type { HexKey } from '@obg/components/boards/hex';
import { add, subtract } from '@obg/components/resources';
import type { GameState, MoveApi, PlayerId } from '@obg/engine';
import { hasCharter } from '../cards';
import { BOARD } from '../map';
import { handOf, isFaceUp, production, stormTargetProblem } from '../queries';
import type { CloudwrightsG } from '../state';

type S = GameState<CloudwrightsG>;
type Empty = Record<string, never>;
export interface NudgePayload {
  die: 0 | 1;
  delta: -1 | 1;
}
export interface StormPayload {
  hex: HexKey | null;
}

/** Throws both dice; the active player may nudge them before production. */
export function applyRoll(d: S, api: MoveApi<Empty>): void {
  const dice: [number, number] = [api.rng.int(1, 6), api.rng.int(1, 6)];
  d.g.dice = dice;
  api.emit({ type: 'Rolled', player: api.player, dice });
  api.setPhase('nudge');
}

/** A nudge is free once per turn with a Crystal Lens, otherwise it costs 1 gold. */
const isFree = (s: S, p: PlayerId): boolean => hasCharter(s, p, 'crystalLens') && !s.g.turn.lensUsed;

export function isNudgeLegal(s: S, p: PlayerId, pl: NudgePayload): true | string {
  const value = (s.g.dice?.[pl.die] ?? 0) + pl.delta;
  if (value < 1 || value > 6) return 'a die stays within 1 to 6';
  if (!isFree(s, p) && !handOf(s, p).gold) return 'a nudge costs 1 gold';
  return true;
}

export function enumerateNudge(s: S, p: PlayerId): NudgePayload[] {
  const all: NudgePayload[] = [0, 1].flatMap((die) => ([-1, 1] as const).map((delta) => ({ die: die as 0 | 1, delta })));
  return all.filter((pl) => isNudgeLegal(s, p, pl) === true);
}

export function applyNudge(d: S, api: MoveApi<NudgePayload>): void {
  const { player, payload } = api;
  if (isFree(d, player)) d.g.turn.lensUsed = true;
  else subtract((d.g.hands[player] ??= {}), { gold: 1 });
  const dice = d.g.dice!;
  dice[payload.die] += payload.delta;
  api.emit({ type: 'Nudged', player, die: payload.die, value: dice[payload.die] });
}

/** Pays out the dice; a double calls the storm. */
export function applyProduce(d: S, api: MoveApi<Empty>): void {
  const gains = production(d);
  for (const [p, bag] of Object.entries(gains)) add((d.g.hands[p] ??= {}), bag);
  api.emit({ type: 'Produced', gains });
  const [a, b] = d.g.dice!;
  api.setPhase(a === b ? 'storm' : 'act');
}

export function isStormLegal(s: S, _p: PlayerId, pl: StormPayload): true | string {
  return stormTargetProblem(s, pl.hex) ?? true;
}

export function enumerateStorm(s: S): StormPayload[] {
  const targets: (HexKey | null)[] = [...BOARD.tiles, null];
  return targets.filter((hex) => hex === null || isFaceUp(s, hex)).map((hex) => ({ hex }));
}

export function applyStorm(d: S, api: MoveApi<StormPayload>): void {
  d.g.storm = api.payload.hex;
  api.emit({ type: 'StormMoved', hex: api.payload.hex });
  api.setPhase('act');
}
