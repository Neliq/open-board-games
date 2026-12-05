import { covers, isBag, subtract, total, type Bag } from '@obg/components/resources';
import type { GameState, MoveApi, PlayerId } from '@obg/engine';
import { RESOURCES, type Resource } from '../constants';
import { handOf, holdLimit, openOfferProblem } from '../queries';
import type { CloudwrightsG } from '../state';
import { freshTurn } from '../setup';

type S = GameState<CloudwrightsG>;
export interface EndTurnPayload {
  discard?: Bag<Resource>;
}

/** Cards that must go back: whatever is held above the limit. */
const excess = (s: S, p: PlayerId): number => Math.max(0, total(handOf(s, p)) - holdLimit(s, p));

export function isEndTurnLegal(s: S, p: PlayerId, pl: EndTurnPayload): true | string {
  const open = openOfferProblem(s);
  if (open) return open;
  const discard = pl.discard ?? {};
  const need = excess(s, p);
  if (!isBag(discard)) return 'a discard needs whole, non-negative counts';
  if (!covers(handOf(s, p), discard)) return 'you cannot discard what you do not hold';
  if (total(discard) !== need) {
    return need === 0 ? 'you are under the hold limit, so nothing is discarded' : `discard exactly ${need}`;
  }
  return true;
}

/** Every way to return the excess: the empty payload when none is due. */
export function enumerateEndTurn(s: S, p: PlayerId): EndTurnPayload[] {
  const need = excess(s, p);
  if (need === 0) return [{}];
  const hand = handOf(s, p);
  const out: EndTurnPayload[] = [];
  const pick = (i: number, left: number, bag: Bag<Resource>): void => {
    if (left === 0) {
      out.push({ discard: { ...bag } });
      return;
    }
    const r = RESOURCES[i];
    if (r === undefined) return;
    for (let n = Math.min(left, hand[r] ?? 0); n >= 0; n--) {
      pick(i + 1, left - n, n > 0 ? { ...bag, [r]: n } : bag);
    }
  };
  pick(0, need, {});
  return out;
}

export function applyEndTurn(d: S, api: MoveApi<EndTurnPayload>): void {
  const { player } = api;
  const discard = api.payload.discard ?? {};
  if (total(discard) > 0) {
    subtract((d.g.hands[player] ??= {}), discard);
    api.emit({ type: 'Discarded', player, bag: discard });
  }
  d.g.turn = freshTurn();
  d.g.dice = null;
  d.g.offer = null;
  api.setPhase('roll');
  api.endTurn();
}
