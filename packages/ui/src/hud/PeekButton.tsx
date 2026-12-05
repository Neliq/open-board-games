import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '@obg/ui/components/button';
import { strings } from '../strings.en';

const isHoldKey = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';

/**
 * Hold-to-peek: `renderSecret()` is only invoked (and its output only in the DOM) while the
 * button is held by pointer or by Space/Enter. Releasing, leaving or blurring hides it again.
 */
export function PeekButton(p: { renderSecret(): ReactNode; label?: string }) {
  const [held, setHeld] = useState(false);
  const hide = () => setHeld(false);
  return (
    <div className="flex flex-col items-center gap-3">
      <Button
        type="button"
        variant="outline"
        className="touch-none select-none"
        data-tutorial-id="peek"
        onPointerDown={(e) => {
          // Revealing the secret shifts layout; without capture the button can slide out from
          // under the pointer, fire pointerleave and hide the secret immediately.
          e.currentTarget.setPointerCapture?.(e.pointerId);
          setHeld(true);
        }}
        onPointerUp={hide}
        onPointerLeave={hide}
        onPointerCancel={hide}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (!isHoldKey(e)) return;
          e.preventDefault();
          setHeld(true);
        }}
        onKeyUp={(e) => {
          if (isHoldKey(e)) hide();
        }}
        onBlur={hide}
      >
        {p.label ?? strings.holdToPeek}
      </Button>
      {held && p.renderSecret()}
    </div>
  );
}
