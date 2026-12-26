import { useState } from 'react';
import type { Level } from '@go-sensei/cards';
import type { GameId } from '../games.ts';

/** One player's choices for one card game, remembered for the next time. */
export interface TableOptions<O> {
  look: 'green' | 'blue' | 'red';
  animate: boolean;
  sound: boolean;
  vibrate: boolean;
  saver: 'auto' | 'on' | 'off';
  /** Name the own hand while playing. */
  rank: boolean;
  places: number;
  /** The other chairs of a new table: a computer player's level, or null for a person. */
  local: readonly Level[];
  online: readonly (Level | null)[];
  time: number | null;
  grace: number;
  speed: 'fast' | 'normal' | 'slow';
  rules: O;
}

const key = (game: GameId) => `einsun-${game}-options`;

export function useTableOptions<O>({ id, first, places }: { id: GameId; first: O; places: number }) {
  const [options, set] = useState<TableOptions<O>>(() => {
    const start: TableOptions<O> = {
      look: 'green', animate: true, sound: true, vibrate: true, saver: 'auto', rank: true, places,
      local: [1, 2, 2, 3, 3], online: [null, null, null, null, null], time: null, grace: 180, speed: 'normal', rules: first,
    };
    try {
      return { ...start, ...JSON.parse(localStorage.getItem(key(id)) ?? '{}') };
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
