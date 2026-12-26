import { useState } from 'react';
import type { Side } from '@go-sensei/board';
import type { GameId } from '../games.ts';
import type { Level, Look } from './def.ts';

/** One player's choices for one game, remembered for the next time. */
export interface Options {
  look: Look;
  legal: boolean;
  /** Letters and numbers beside the board, and the difference in material. Only some games offer them. */
  coords: boolean;
  material: boolean;
  animate: boolean;
  sound: boolean;
  vibrate: boolean;
  saver: 'auto' | 'on' | 'off';
  level: Level | 'auto';
  /** The level that "auto" has reached, and how many games in a row were won (positive) or lost. */
  auto: { level: Level; streak: number };
  speed: 'fast' | 'normal' | 'slow';
  side: Side | 'random';
  time: number | null;
  grace: number | null;
}

const FIRST: Options = {
  look: 'classic', legal: true, coords: true, material: true, animate: true, sound: true, vibrate: true, saver: 'auto',
  level: 1, auto: { level: 2, streak: 0 }, speed: 'normal', side: 0, time: null, grace: 300,
};
const key = (game: GameId) => `einsun-${game}-options`;

export function readOptions(game: GameId): Options {
  try {
    return { ...FIRST, ...JSON.parse(localStorage.getItem(key(game)) ?? '{}') };
  } catch {
    return FIRST;
  }
}
export function writeOptions(game: GameId, change: Partial<Options>): Options {
  const next = { ...readOptions(game), ...change };
  try {
    localStorage.setItem(key(game), JSON.stringify(next));
  } catch { /* Private mode: the choices last for this visit only. */ }
  return next;
}
export function useOptions(game: GameId) {
  const [options, set] = useState(() => readOptions(game));
  return { options, change: (c: Partial<Options>) => set({ ...options, ...c, ...writeOptions(game, c) }) };
}

/** Two results in a row in the same direction move the level by one. A draw starts the count again. */
export function adapt({ level, streak }: Options['auto'], won: boolean | null): Options['auto'] {
  if (won === null) return { level, streak: 0 };
  const next = won ? Math.max(0, streak) + 1 : Math.min(0, streak) - 1;
  if (Math.abs(next) < 2) return { level, streak: next };
  return { level: Math.min(5, Math.max(1, level + Math.sign(next))) as Level, streak: 0 };
}

const { deviceMemory = 8, hardwareConcurrency = 8 } = navigator as { deviceMemory?: number; hardwareConcurrency?: number };
const weak = deviceMemory <= 3 || hardwareConcurrency <= 2;
export const saving = (o: Pick<Options, 'saver'>) => o.saver === 'on' || (o.saver === 'auto' && weak);
