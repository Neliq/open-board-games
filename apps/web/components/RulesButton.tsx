import { Button } from '@obg/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@obg/ui/components/dialog';
import { strings } from '../lib/strings.en';

/** Placeholder until Plan 3 ships the rulebook. */
export function RulesButton() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {strings.game.rules}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{strings.game.rulesTitle}</DialogTitle>
          <DialogDescription>{strings.game.rulesComingSoon}</DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>
  );
}
