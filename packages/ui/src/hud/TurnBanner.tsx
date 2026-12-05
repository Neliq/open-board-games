import { Badge } from '@obg/ui/components/badge';
import { strings } from '../strings.en';

export function TurnBanner(p: { name: string; isBot: boolean }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-full border bg-card/90 px-4 py-1.5 text-sm font-semibold text-card-foreground shadow-sm"
    >
      <span>{strings.turnOf(p.name)}</span>
      {p.isBot && <Badge variant="secondary">{strings.bot}</Badge>}
    </div>
  );
}
