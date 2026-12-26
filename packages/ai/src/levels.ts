import type { Level, Profile } from './types.ts';

export interface LevelPlan {
  /** Upper bound on search visits; the device profile may lower it for the strongest levels. */
  visits: number;
  /** Widens the root search so weaker levels have plausible alternatives to choose from. */
  wideRootNoise: number;
  rootPolicyTemperature: number;
  /** Points a level gives up without noticing. 0 = always the most-searched move. */
  scoreBlur: number;
  /** Chance of a purely instinctive local move. */
  slip: number;
}

export const PROFILES: Record<Profile, { visits: number; ms: number }> = {
  lite: { visits: 24, ms: 3_000 },
  balanced: { visits: 64, ms: 8_000 },
  strong: { visits: 200, ms: 20_000 },
};

export function planFor(level: Level, profile: Profile): LevelPlan {
  const cap = PROFILES[profile].visits;
  switch (level) {
    case 1: return { visits: 16, wideRootNoise: 2, rootPolicyTemperature: 4, scoreBlur: 8, slip: 0.35 };
    case 2: return { visits: 16, wideRootNoise: 2, rootPolicyTemperature: 3, scoreBlur: 2.5, slip: 0.08 };
    case 3: return { visits: 16, wideRootNoise: 1, rootPolicyTemperature: 2, scoreBlur: 1, slip: 0 };
    case 4: return { visits: Math.max(8, Math.round(cap / 4)), wideRootNoise: 0, rootPolicyTemperature: 1, scoreBlur: 0, slip: 0 };
    case 5: return { visits: cap, wideRootNoise: 0, rootPolicyTemperature: 1, scoreBlur: 0, slip: 0 };
  }
}
