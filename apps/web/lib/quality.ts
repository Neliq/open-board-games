import { useState } from 'react';
import { detectQuality, resolveQuality, type QualityChoice } from '@obg/renderer';

const KEY = 'obg:quality';
const CHOICES: readonly string[] = ['auto', 'high', 'lite'] satisfies QualityChoice[];

/** The stored graphics choice; `auto` when unset, unknown or when storage throws. */
export function readQualityChoice(): QualityChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v !== null && CHOICES.includes(v) ? (v as QualityChoice) : 'auto';
  } catch {
    return 'auto';
  }
}

/** Storage can throw (private mode, quota): the choice then lasts for this page only. */
export function writeQualityChoice(c: QualityChoice): void {
  try {
    localStorage.setItem(KEY, c);
  } catch {
    /* a nicety; never break the table */
  }
}

function detect(): 'high' | 'lite' {
  // `deviceMemory` is Chromium-only and missing from the DOM typings.
  const memory = 'deviceMemory' in navigator ? navigator.deviceMemory : undefined;
  return detectQuality({
    cores: navigator.hardwareConcurrency || undefined,
    memoryGb: typeof memory === 'number' ? memory : undefined,
    screenWidth: innerWidth,
    dpr: devicePixelRatio,
  });
}

/**
 * The match/tutorial canvas tier. `demote()` drops this session to `lite` (effects failed or the
 * frame rate collapsed) without touching the stored choice; picking a choice clears it. Browser-only.
 */
export function useQualitySetting() {
  const [choice, setChoiceState] = useState(readQualityChoice);
  const [detected] = useState(detect);
  const [demoted, setDemoted] = useState(false);
  const tier: 'high' | 'lite' = demoted ? 'lite' : resolveQuality(choice, detected);
  const setChoice = (c: QualityChoice) => {
    writeQualityChoice(c);
    setChoiceState(c);
    setDemoted(false);
  };
  const demote = () => setDemoted(true);
  return { choice, tier, setChoice, demote };
}
