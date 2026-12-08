import { randomInt, randomUUID } from 'node:crypto';
import {
  actorOf,
  applyMove,
  createMatch,
  redactForViewer,
  type GameEvent,
  type GameState,
  type PlayerId,
  type Seat,
} from '@obg/engine';
import { findDefinition, findManifest } from './games';
import { randomSeed } from './seats';

/**
 * Online rooms, held in this server process's memory: one authoritative match per room, joined
 * with a short code. Each player holds a secret token; they only ever receive their own
 * `playerView`.
 * shortcut: in-memory and single-process (lost on restart, no horizontal scaling); move to the
 * planned Colyseus server + SQLite action log when matches must survive deploys.
 */

export interface RoomSnapshot {
  code: string;
  gameId: string;
  you: PlayerId;
  host: PlayerId;
  seats: Seat[];
  /** Bumped on every change; consecutive versions mean `match.events` lead from the last view to this one. */
  version: number;
  /** null while the room is still a lobby. */
  match: { view: GameState<unknown>; events: GameEvent[] } | null;
}

interface Room {
  code: string;
  gameId: string;
  host: PlayerId;
  players: (Seat & { token: string })[];
  map?: string;
  state: GameState<unknown> | null;
  events: GameEvent[];
  version: number;
  listeners: Set<() => void>;
  touched: number;
}

export class RoomError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** No 0/O, 1/I/L: codes are read aloud and typed by hand. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;
const MAX_ROOMS = 1000;
const IDLE_MS = 12 * 60 * 60 * 1000;

// On globalThis so every route bundle (and dev hot reloads) share one registry.
const registry = globalThis as { __obgRooms?: Map<string, Room> };
const rooms = (registry.__obgRooms ??= new Map());

export function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isRoomCode(code: string): boolean {
  return code.length === CODE_LENGTH && [...code].every((c) => ALPHABET.includes(c));
}

function cleanName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (name === '' || name.length > 24) throw new RoomError(400, 'Enter a name of 1 to 24 characters.');
  return name;
}

function sweep(now: number) {
  for (const [code, r] of rooms) if (r.listeners.size === 0 && now - r.touched > IDLE_MS) rooms.delete(code);
}

function changed(r: Room, events: GameEvent[] = []) {
  r.version++;
  r.events = events;
  r.touched = Date.now();
  for (const l of r.listeners) l();
}

export function findRoom(code: string): Room | undefined {
  return rooms.get(normalizeCode(code));
}

function room(code: string): Room {
  const r = findRoom(code);
  if (!r) throw new RoomError(404, 'No room with that code.');
  return r;
}

function seatOf(r: Room, token: unknown) {
  const p = typeof token === 'string' ? r.players.find((s) => s.token === token) : undefined;
  if (!p) throw new RoomError(403, 'You are not seated in this room.');
  return p;
}

function addPlayer(r: Room, name: string): string {
  const token = randomUUID();
  r.players.push({ id: `p${r.players.length + 1}`, name, kind: 'human', token });
  return token;
}

export function createRoom(gameId: unknown, name: unknown): { code: string; token: string } {
  const manifest = typeof gameId === 'string' ? findManifest(gameId) : undefined;
  if (!manifest) throw new RoomError(400, 'Unknown game.');
  const host = cleanName(name);
  const now = Date.now();
  sweep(now);
  if (rooms.size >= MAX_ROOMS) throw new RoomError(503, 'Too many open rooms, try again later.');
  let code: string;
  do code = Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  while (rooms.has(code));
  const r: Room = {
    code,
    gameId: manifest.id,
    host: 'p1',
    players: [],
    state: null,
    events: [],
    version: 0,
    listeners: new Set(),
    touched: now,
  };
  const token = addPlayer(r, host);
  rooms.set(code, r);
  return { code, token };
}

export function joinRoom(code: string, name: unknown): { token: string } {
  const r = room(code);
  const n = cleanName(name);
  if (r.state) throw new RoomError(409, 'This game has already started.');
  if (r.players.length >= findManifest(r.gameId)!.players.max) throw new RoomError(409, 'This room is full.');
  if (r.players.some((p) => p.name.toLocaleLowerCase() === n.toLocaleLowerCase())) {
    throw new RoomError(409, 'Someone at the table already has that name.');
  }
  const token = addPlayer(r, n);
  changed(r);
  return { token };
}

function newMatch(r: Room) {
  try {
    r.state = createMatch(findDefinition(r.gameId)!, { players: r.players.map((p) => p.id), seed: randomSeed(), map: r.map });
  } catch (e) {
    throw new RoomError(400, e instanceof Error ? e.message : String(e));
  }
}

/** Host only, from the lobby; `map` undefined = the game's default. */
export function startRoom(code: string, token: unknown, map: unknown): void {
  const r = room(code);
  if (seatOf(r, token).id !== r.host) throw new RoomError(403, 'Only the host can start the game.');
  if (r.state) throw new RoomError(409, 'This game has already started.');
  r.map = typeof map === 'string' ? map : undefined;
  newMatch(r);
  changed(r);
}

/** Any seated player, once the game is over; a no-op otherwise (a second "Play again" click). */
export function restartRoom(code: string, token: unknown): void {
  const r = room(code);
  seatOf(r, token);
  if (!r.state?.ctx.gameover) return;
  newMatch(r);
  changed(r);
}

export function moveInRoom(code: string, token: unknown, req: unknown): void {
  const r = room(code);
  const p = seatOf(r, token);
  if (!r.state) throw new RoomError(409, 'The game has not started yet.');
  if (!req || typeof req !== 'object' || !('move' in req) || typeof req.move !== 'string') {
    throw new RoomError(400, 'Malformed move.');
  }
  if (actorOf(r.state.ctx) !== p.id) throw new RoomError(409, 'not your turn');
  const payload = 'payload' in req ? req.payload : undefined;
  const res = applyMove(findDefinition(r.gameId)!, r.state, p.id, { move: req.move, payload });
  if (!res.ok) throw new RoomError(400, res.error);
  r.state = res.state;
  changed(r, res.events);
}

export function snapshot(r: Room, you: PlayerId): RoomSnapshot {
  const def = findDefinition(r.gameId)!;
  return {
    code: r.code,
    gameId: r.gameId,
    you,
    host: r.host,
    seats: r.players.map(({ id, name, kind }) => ({ id, name, kind })),
    version: r.version,
    match: r.state
      ? { view: def.playerView ? def.playerView(r.state, you) : redactForViewer(r.state, you), events: r.events }
      : null,
  };
}

/** Calls `send` with the seat's snapshot now and after every change, until the returned stop. */
export function watchRoom(code: string, token: unknown, send: (s: RoomSnapshot) => void): () => void {
  const r = room(code);
  const { id } = seatOf(r, token);
  const listener = () => send(snapshot(r, id));
  r.listeners.add(listener);
  listener();
  return () => {
    r.listeners.delete(listener);
    r.touched = Date.now();
  };
}

/** JSON `{ error }` with the RoomError's status; malformed JSON bodies are a 400; anything else rethrows. */
export function roomErrorResponse(e: unknown): Response {
  if (e instanceof RoomError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof SyntaxError) return Response.json({ error: 'Malformed request.' }, { status: 400 });
  throw e;
}
