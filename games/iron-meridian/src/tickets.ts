import { CITIES, ROUTES } from './map';
import type { TicketProps } from './state';

/** The fewest trains that join two cities: a ticket is worth exactly that. */
function shortest(from: string, to: string): number {
  const dist: Record<string, number> = { [from]: 0 };
  const open = new Set(Object.keys(CITIES));
  while (open.size > 0) {
    let city: string | null = null;
    for (const c of open) if (dist[c] !== undefined && (city === null || dist[c]! < dist[city]!)) city = c;
    if (city === null) break;
    if (city === to) return dist[city]!;
    open.delete(city);
    for (const r of Object.values(ROUTES)) {
      if (r.a !== city && r.b !== city) continue;
      const next = r.a === city ? r.b : r.a;
      const d = dist[city]! + r.length;
      if (open.has(next) && d < (dist[next] ?? Infinity)) dist[next] = d;
    }
  }
  throw new Error(`No way from ${from} to ${to}`);
}

const LONG: [string, string][] = [
  ['skerry', 'eastreach'],
  ['halvard', 'pearlmouth'],
  ['vargstad', 'saline'],
  ['isbrekk', 'westmoor'],
  ['frostmere', 'pearlmouth'],
  ['brightspire', 'valecross'],
];

const REGULAR: [string, string][] = [
  ['frostmere', 'yarrow'],
  ['copperton', 'sunhold'],
  ['ashford', 'saline'],
  ['elmrow', 'highcrag'],
  ['vargstad', 'stonehollow'],
  ['duskwater', 'lindqvist'],
  ['ironpass', 'valecross'],
  ['halvard', 'quarrow'],
  ['norhaven', 'zephyr'],
  ['corvel', 'coralis'],
  ['amberlight', 'eastreach'],
  ['redmarsh', 'dunmore'],
  ['gallowmere', 'umberlee'],
  ['kelvane', 'thornwick'],
  ['skerry', 'westmoor'],
  ['tallow', 'pearlmouth'],
  ['isbrekk', 'oskarne'],
  ['elmrow', 'brightspire'],
  ['ashford', 'stonehollow'],
  ['vargstad', 'valecross'],
  ['saline', 'yarrow'],
  ['duskwater', 'westmoor'],
  ['norhaven', 'corvel'],
  ['ironpass', 'sunhold'],
  ['frostmere', 'tallow'],
  ['halvard', 'highcrag'],
  ['kelvane', 'dunmore'],
  ['amberlight', 'pearlmouth'],
  ['skerry', 'zephyr'],
  ['copperton', 'eastreach'],
  ['umberlee', 'coralis'],
  ['brightspire', 'lindqvist'],
  ['gallowmere', 'thornwick'],
  ['isbrekk', 'stonehollow'],
  ['elmrow', 'redmarsh'],
  ['frostmere', 'quarrow'],
  ['vargstad', 'oskarne'],
  ['highcrag', 'quarrow'],
  ['ironpass', 'oskarne'],
  ['ashford', 'coralis'],
];

const ticket = (a: string, b: string, long: boolean): TicketProps => ({ a, b, points: shortest(a, b), long });

/** Every ticket by id: `long:<n>` (6) and `ticket:<n>` (40). */
export const TICKETS: Readonly<Record<string, TicketProps>> = Object.fromEntries([
  ...LONG.map(([a, b], i) => [`long:${i}`, ticket(a, b, true)]),
  ...REGULAR.map(([a, b], i) => [`ticket:${i}`, ticket(a, b, false)]),
]);

/** The ticket joining two cities. */
export function ticketBetween(a: string, b: string): string {
  const id = Object.keys(TICKETS).find((k) => {
    const t = TICKETS[k]!;
    return (t.a === a && t.b === b) || (t.a === b && t.b === a);
  });
  if (id === undefined) throw new Error(`No ticket ${a}–${b}`);
  return id;
}
