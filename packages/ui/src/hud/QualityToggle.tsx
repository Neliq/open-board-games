import { Button } from '@obg/ui/components/button';
import { strings } from '../strings.en';

type Choice = 'auto' | 'high' | 'lite';
const NEXT: Record<Choice, Choice> = { auto: 'high', high: 'lite', lite: 'auto' };

/** Cycles the graphics setting auto → high → lite. */
export function QualityToggle(p: { choice: Choice; onChange(c: Choice): void }) {
  return (
    <Button
      size="sm"
      variant="outline"
      className="pointer-events-auto bg-card/90"
      title={strings.qualityHint}
      onClick={() => p.onChange(NEXT[p.choice])}
    >
      {strings.quality[p.choice]}
    </Button>
  );
}
