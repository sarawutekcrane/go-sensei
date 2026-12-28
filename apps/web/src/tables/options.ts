import { useState } from 'react';
import type { Level } from '@go-sensei/cards';
import type { GameId } from '../games.ts';

/** One player's choices for one card game, remembered for the next time. */
export interface TableOptions<O> {
  /** Name the own hand while playing. */
  rank: boolean;
  /** Bingo: count the squares still missing, and say the numbers aloud. */
  count: boolean;
  voice: boolean;
  places: number;
  /** The other chairs of a new table: a computer player's level, or null for a person. */
  local: readonly Level[];
  online: readonly (Level | null)[];
  time: number | null;
  grace: number;
  speed: 'fast' | 'normal' | 'slow';
  rules: O;
}

/** One for each other chair of the largest table. */
const LOCAL: readonly Level[] = [1, 2, 2, 3, 3, 3, 4];
const key = (game: GameId) => `einsun-${game}-options`;

export function useTableOptions<O>({ id, first, places }: { id: GameId; first: O; places: number }) {
  const [options, set] = useState<TableOptions<O>>(() => {
    const start: TableOptions<O> = {
      rank: true, count: true, voice: true, places,
      local: LOCAL, online: Array<null>(LOCAL.length).fill(null), time: null, grace: 180, speed: 'normal', rules: first,
    };
    try {
      const kept = { ...start, ...JSON.parse(localStorage.getItem(key(id)) ?? '{}') } as TableOptions<O>;
      // Choices from when no table had more than six seats.
      return { ...kept, local: LOCAL.map((l, i) => kept.local[i] ?? l), online: LOCAL.map((_, i) => kept.online[i] ?? null) };
    } catch {
      return start;
    }
  });
  const change = (c: Partial<TableOptions<O>>) => {
    const next = { ...options, ...c };
    set(next);
    try {
      localStorage.setItem(key(id), JSON.stringify(next));
    } catch { /* Private mode: the choices last for this visit only. */ }
  };
  return { options, change };
}
