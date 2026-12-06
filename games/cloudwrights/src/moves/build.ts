import type { CornerId, EdgeId, HexKey } from '@obg/components/boards/hex';
import { payWithWild, subtract, add, type Bag } from '@obg/components/resources';
import { moveEntities, type GameState, type MoveApi, type PlayerId } from '@obg/engine';
import { hasCharter } from '../cards';
import { BANNER_MIN, COSTS, ids, type Resource } from '../constants';
import { BOARD } from '../map';
import { handOf, isFaceUp, openOfferProblem, piecesLeft } from '../queries';
import type { CloudwrightsG, TileProps } from '../state';

type S = GameState<CloudwrightsG>;
export type BuildKind = 'bridge' | 'camp' | 'village';
export interface BuildPayload {
  kind: BuildKind;
  at: EdgeId | CornerId;
}

/**
 * Corners `p` can build out from: their own buildings, and the ends of their bridges unless a
 * rival's building sits there (a bridge does not extend through a rival's corner).
 */
export function connectedCorners(s: S, p: PlayerId): Set<CornerId> {
  const out = new Set<CornerId>();
  for (const [c, b] of Object.entries(s.g.buildings)) if (b.owner === p) out.add(c);
  for (const [e, owner] of Object.entries(s.g.bridges)) {
    if (owner !== p) continue;
    for (const c of BOARD.edges[e]!.corners) if (!s.g.buildings[c]) out.add(c);
  }
  return out;
}

/** What the next bridge costs `p`: free after Tailwind, 1 timber for the first with Sky Ferry. */
function bridgeCost(s: S, p: PlayerId): Bag<Resource> {
  if (s.g.turn.freeBridges > 0) return {};
  if (hasCharter(s, p, 'skyFerry') && !s.g.turn.ferryUsed) return { timber: 1 };
  return COSTS.bridge;
}

const costOf = (s: S, p: PlayerId, kind: BuildKind): Bag<Resource> =>
  kind === 'bridge' ? bridgeCost(s, p) : COSTS[kind];

function placementProblem(s: S, p: PlayerId, { kind, at }: BuildPayload): string | null {
  const left = piecesLeft(s, p);
  if (left[kind] <= 0) return `you have no ${kind}s left`;
  if (kind === 'bridge') {
    const edge = BOARD.edges[at];
    if (!edge) return `unknown edge: ${at}`;
    if (s.g.bridges[at]) return 'that edge already has a bridge';
    const mine = connectedCorners(s, p);
    return edge.corners.some((c) => mine.has(c)) ? null : 'a bridge must touch your building or bridge';
  }
  const corner = BOARD.corners[at];
  if (!corner) return `unknown corner: ${at}`;
  if (kind === 'village') {
    const b = s.g.buildings[at];
    return b?.owner === p && b.kind === 'camp' ? null : 'a village upgrades one of your camps';
  }
  if (s.g.buildings[at]) return 'that corner is taken';
  if (corner.adjacent.some((a) => s.g.buildings[a])) return 'a building is next to that corner';
  if (!corner.edges.some((e) => s.g.bridges[e] === p)) return 'a camp needs one of your bridges touching it';
  if (!corner.hexes.some((k) => isFaceUp(s, k))) return 'a camp needs a face-up tile';
  return null;
}

export function isBuildLegal(s: S, p: PlayerId, pl: BuildPayload): true | string {
  const open = openOfferProblem(s);
  if (open) return open;
  const problem = placementProblem(s, p, pl);
  if (problem) return problem;
  return payWithWild(handOf(s, p), costOf(s, p, pl.kind), 'gold') ? true : `you cannot pay for a ${pl.kind}`;
}

export function enumerateBuild(s: S, p: PlayerId): BuildPayload[] {
  const all: BuildPayload[] = [
    ...Object.keys(BOARD.edges).map((at) => ({ kind: 'bridge' as const, at })),
    ...Object.keys(BOARD.corners).flatMap((at) => [
      { kind: 'camp' as const, at },
      { kind: 'village' as const, at },
    ]),
  ];
  return all.filter((pl) => isBuildLegal(s, p, pl) === true);
}

/**
 * Flips the face-down tile at `hex` (if any) face up: it pays `p` 1 gold (2 with a Prospector) and
 * counts as one of their flips. A tile flipped now produces from the next roll on.
 */
export function flipTile(d: S, p: PlayerId, hex: HexKey, api: Pick<MoveApi<unknown>, 'emit'>): void {
  const tile = d.table.zones[ids.frontier(hex)]?.entities[0];
  if (tile === undefined) return;
  moveEntities(d.table, [tile], ids.island(hex));
  add((d.g.hands[p] ??= {}), { gold: hasCharter(d, p, 'prospector') ? 2 : 1 });
  d.g.flips[p] = (d.g.flips[p] ?? 0) + 1;
  const { kind, face } = d.table.entities[tile]!.props as unknown as TileProps;
  api.emit({ type: 'Flipped', hex, tile: { kind, face }, player: p });
}

/** Gives `p` the Pathfinder banner when their flips now beat the holder's. */
function claimBanner(d: S, p: PlayerId, api: Pick<MoveApi<unknown>, 'emit'>): void {
  const mine = d.g.flips[p] ?? 0;
  const holder = d.g.banner;
  if (holder !== p && mine >= BANNER_MIN && (holder === null || mine > (d.g.flips[holder] ?? 0))) {
    d.g.banner = p;
    api.emit({ type: 'BannerTaken', player: p });
  }
}

/** Flips one tile and settles the banner (Expedition). */
export function exploreTile(d: S, p: PlayerId, hex: HexKey, api: Pick<MoveApi<unknown>, 'emit'>): void {
  flipTile(d, p, hex, api);
  claimBanner(d, p, api);
}

/** Flips every face-down tile on `edge` face up (see `flipTile`) and settles the banner. */
export function explore(d: S, p: PlayerId, edge: EdgeId, api: Pick<MoveApi<unknown>, 'emit'>): void {
  for (const hex of BOARD.edges[edge]!.hexes) flipTile(d, p, hex, api);
  claimBanner(d, p, api);
}

export function applyBuild(d: S, api: MoveApi<BuildPayload>): void {
  const { player, payload } = api;
  const { kind, at } = payload;
  const cost = costOf(d, player, kind);
  if (kind === 'bridge') {
    if (d.g.turn.freeBridges > 0) d.g.turn.freeBridges--;
    else if (hasCharter(d, player, 'skyFerry') && !d.g.turn.ferryUsed) d.g.turn.ferryUsed = true;
  }
  const hand = (d.g.hands[player] ??= {});
  subtract(hand, payWithWild(hand, cost, 'gold')!);
  if (kind === 'bridge') d.g.bridges[at] = player;
  else d.g.buildings[at] = { owner: player, kind: kind === 'camp' ? 'camp' : 'village' };
  api.emit({ type: 'Built', player, kind, at });
  if (kind === 'bridge') explore(d, player, at, api);
}
