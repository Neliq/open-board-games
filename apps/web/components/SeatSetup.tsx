'use client';

import { useId, useState, type FormEvent } from 'react';
import type { GameMap, Seat, SeatKind } from '@obg/engine';
import { Button } from '@obg/ui/components/button';
import { Input } from '@obg/ui/components/input';
import { Label } from '@obg/ui/components/label';
import { defaultSeats, validateSeats, type SeatConfig } from '../lib/seats';
import { strings } from '../lib/strings.en';

const SELECT_CLASS =
  'h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30 [&>option]:bg-popover [&>option]:text-popover-foreground';

/**
 * Map (when the game offers several), seat count, names and human/bot per seat; Start is enabled
 * only for a valid table. `map` is undefined when the game has no maps.
 */
export function SeatSetup(p: {
  players: { min: number; max: number };
  maps?: readonly GameMap[];
  onStart(seats: Seat[], map?: string): void;
}) {
  const { min, max } = p.players;
  const id = useId();
  const [seats, setSeats] = useState<SeatConfig[]>(() => defaultSeats(min));
  const [map, setMap] = useState(p.maps?.[0]?.id);
  const result = validateSeats(seats, p.players);

  const setCount = (n: number) =>
    setSeats((cur) => (n <= cur.length ? cur.slice(0, n) : [...cur, ...defaultSeats(n).slice(cur.length)]));
  const update = (i: number, patch: Partial<SeatConfig>) =>
    setSeats((cur) => cur.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (result.ok) p.onStart(result.seats, map);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      {p.maps && p.maps.length > 1 && (
        <div className="flex items-center gap-3">
          <Label htmlFor={`${id}-map`}>{strings.setup.map}</Label>
          <select id={`${id}-map`} className={SELECT_CLASS} value={map} onChange={(e) => setMap(e.target.value)}>
            {p.maps.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="flex items-center gap-3">
        <Label htmlFor={`${id}-count`}>{strings.setup.count}</Label>
        <select
          id={`${id}-count`}
          className={SELECT_CLASS}
          value={seats.length}
          onChange={(e) => setCount(Number(e.target.value))}
        >
          {Array.from({ length: max - min + 1 }, (_, i) => min + i).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
      <ol className="flex flex-col gap-3">
        {seats.map((seat, i) => (
          <li key={i} className="flex items-center gap-3">
            <Input
              aria-label={strings.setup.seatName(i + 1)}
              value={seat.name}
              maxLength={24}
              onChange={(e) => update(i, { name: e.target.value })}
            />
            <select
              aria-label={strings.setup.seatKind(i + 1)}
              className={SELECT_CLASS}
              value={seat.kind}
              onChange={(e) => update(i, { kind: e.target.value as SeatKind })}
            >
              <option value="human">{strings.setup.human}</option>
              <option value="bot">{strings.setup.bot}</option>
            </select>
          </li>
        ))}
      </ol>
      {!result.ok && (
        <p role="alert" className="text-sm text-destructive">
          {result.error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={!result.ok}>
        {strings.setup.start}
      </Button>
    </form>
  );
}
