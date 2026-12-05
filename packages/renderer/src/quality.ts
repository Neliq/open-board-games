export type QualityTier = 'high' | 'lite' | 'diagram';
export type QualityChoice = 'auto' | 'high' | 'lite';

export interface QualityProfile {
  post: boolean;
  shadowMap: number;
  propDensity: 1 | 0.5;
  ambient: boolean;
  simpleWater: boolean;
}

/** Weak devices (few cores, little memory, small high-DPI screens) get `lite`; missing hints mean `high`. */
export function detectQuality(env: {
  cores?: number;
  memoryGb?: number;
  screenWidth: number;
  dpr: number;
}): 'high' | 'lite' {
  if (env.cores !== undefined && env.cores <= 4) return 'lite';
  if (env.memoryGb !== undefined && env.memoryGb <= 4) return 'lite';
  if (env.screenWidth < 768 && env.dpr >= 2.5) return 'lite';
  return 'high';
}

export function resolveQuality(choice: QualityChoice, detected: 'high' | 'lite'): 'high' | 'lite' {
  return choice === 'auto' ? detected : choice;
}

export function qualityProfile(t: QualityTier): QualityProfile {
  switch (t) {
    case 'high':
      return { post: true, shadowMap: 2048, propDensity: 1, ambient: true, simpleWater: false };
    case 'lite':
      return { post: false, shadowMap: 1024, propDensity: 0.5, ambient: true, simpleWater: true };
    case 'diagram':
      return { post: false, shadowMap: 1024, propDensity: 0.5, ambient: false, simpleWater: true };
  }
}
