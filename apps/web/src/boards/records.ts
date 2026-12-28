import type { Result, Side } from '@go-sensei/board';
import type { GameId } from '../games.ts';
import { createStore } from '../store.ts';
import type { Level } from '../play-options.tsx';

/** A game on this device, against the AI or between two people. */
export interface BoardRecord {
  v: 1;
  id: string;
  game: GameId;
  createdAt: number;
  updatedAt: number;
  ai: { human: Side; level: Level; /** The level follows the player's results. */ adaptive: boolean } | null;
  /** Seconds for each side, or null. */
  time: number | null;
  /** Milliseconds left for each side in a timed game. */
  left: readonly [number, number] | null;
  /** Milliseconds this game was on the screen. */
  played: number;
  /** Moves as plain data; each game reads its own. */
  moves: readonly unknown[];
  result: Result | null;
}

/** Kept apart from Go's saved games, so neither can harm the other. */
export const boardGames = createStore<BoardRecord>('einsun-boards', 'einsun-boards-pending');

export function createBoardRecord(game: GameId, time: number | null, ai: BoardRecord['ai']): BoardRecord {
  const now = Date.now();
  return { v: 1, id: crypto.randomUUID(), game, createdAt: now, updatedAt: now, ai, time, left: time === null ? null : [time * 1000, time * 1000], played: 0, moves: [], result: null };
}

/** Whether the clock of the side to move runs. Each side's first turn is free, and the AI is not timed because its speed depends on the device. */
export const timed = (r: BoardRecord, turn: Side): boolean => r.left !== null && !r.result && r.moves.length >= 2 && (!r.ai || r.ai.human === turn);

/** Charges time that passed on the screen to the side that was to move. */
export function spend(r: BoardRecord, turn: Side, ms: number): BoardRecord {
  if (r.result || ms <= 0) return r;
  const next = { ...r, played: r.played + ms };
  if (!timed(r, turn)) return next;
  const left: [number, number] = [...r.left!];
  left[turn] = Math.max(0, left[turn] - ms);
  return { ...next, left };
}
