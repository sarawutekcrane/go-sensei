import { PROFILES, positionQuery, type Profile } from '@go-sensei/ai';
import { advise, positionsOf, type Advice, type PositionNote } from '@go-sensei/coach';
import type { Action, GameConfig, GameState } from '@go-sensei/rules';
import { katago } from './providers.ts';

/**
 * The coach uses the KataGo files already installed on this device, so it works the same with or without a
 * connection and sends nothing anywhere. It is separate from the opponent: levels do not affect it.
 */
export async function askCoach(state: GameState, profile: Profile, signal: AbortSignal): Promise<Advice> {
  const { visits, ms } = PROFILES[profile];
  const { reply } = await katago.search({ ...positionQuery(state.config, state.actions), visits: Math.min(visits, 100) }, ms, signal);
  return advise(state, reply);
}

/** A short search per position: 8 visits on 19x19 and 16 on the smaller boards. */
export async function reviewGame(config: GameConfig, actions: readonly Action[], onProgress: (share: number) => void, signal: AbortSignal): Promise<(PositionNote | null)[]> {
  const positions = positionsOf(config, actions);
  const notes: (PositionNote | null)[] = [];
  for (const state of positions) {
    if (state) {
      const { reply } = await katago.search({ ...positionQuery(config, state.actions), visits: config.size === 19 ? 8 : 16 }, 5_000, signal);
      const { lead, candidates } = advise(state, reply);
      notes.push({ lead, best: candidates[0]!.move });
    } else notes.push(null);
    onProgress(notes.length / positions.length);
  }
  return notes;
}
