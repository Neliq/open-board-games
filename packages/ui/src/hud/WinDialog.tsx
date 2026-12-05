import type { ReactNode } from 'react';
import { Button } from '@obg/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@obg/ui/components/dialog';
import { strings } from '../strings.en';

export function WinDialog(p: {
  open: boolean;
  winnerNames: string[];
  reveal: ReactNode;
  onPlayAgain(): void;
  onHome(): void;
}) {
  return (
    <Dialog open={p.open}>
      <DialogContent showCloseButton={false} onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{strings.gameOver}</DialogTitle>
          <DialogDescription>{strings.winnersLine(p.winnerNames)}</DialogDescription>
        </DialogHeader>
        {p.reveal}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={p.onHome}>
            {strings.home}
          </Button>
          <Button type="button" onClick={p.onPlayAgain}>
            {strings.playAgain}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
