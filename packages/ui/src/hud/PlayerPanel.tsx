import { cn } from 'cn';
import { Badge } from '@obg/ui/components/badge';
import { strings } from '../strings.en';
import type { HudSeat } from './types';

export function PlayerPanel(p: { seats: HudSeat[]; current: string; winners?: string[] }) {
  return (
    <ul aria-label={strings.players} className="flex flex-col gap-1">
      {p.seats.map((seat) => {
        const isCurrent = seat.id === p.current;
        return (
          <li
            key={seat.id}
            aria-current={isCurrent ? 'true' : undefined}
            className={cn(
              'flex items-center gap-2 rounded-md border bg-card/80 px-3 py-1.5 text-sm text-card-foreground',
              isCurrent && 'border-primary ring-2 ring-primary',
            )}
          >
            <span className="font-medium">{seat.name}</span>
            {seat.kind === 'bot' && <Badge variant="secondary">{strings.bot}</Badge>}
            {p.winners?.includes(seat.id) && <Badge>{strings.winner}</Badge>}
          </li>
        );
      })}
    </ul>
  );
}
