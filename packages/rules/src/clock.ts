import type { Color, GameState, TimeControl } from './types.ts';

/** What one player has left. `periods` includes the one being used once the main time is gone. */
export interface TimeLeft { main: number; periods: number }

/** Both players' time in milliseconds, plus what the player to move has already used on this turn. */
export interface Clock { B: TimeLeft; W: TimeLeft; spent: number }

export interface ClockReading {
  /** Whether the main time is still running, rather than a byo-yomi period. */
  main: boolean;
  ms: number;
  periods: number;
}

export function newClock({ main, periods }: TimeControl): Clock {
  const left = { main: main * 1000, periods };
  return { B: left, W: left, spent: 0 };
}

/** What the clock shows after `spent` ms of a turn, or null once the time has run out. */
export function readClock({ period }: TimeControl, left: TimeLeft, spent: number): ClockReading | null {
  if (spent < left.main) return { main: true, ms: left.main - spent, periods: left.periods };
  const over = spent - left.main;
  const length = period * 1000;
  const periods = left.periods - (length > 0 ? Math.floor(over / length) : 0);
  return periods > 0 ? { main: false, ms: length - (over % length), periods } : null;
}

/** What is left after a turn of `spent` ms: a period that was not used up is whole again. Null means the time ran out. */
export function spendTime(control: TimeControl, left: TimeLeft, spent: number): TimeLeft | null {
  const now = readClock(control, left, spent);
  return now && { main: now.main ? now.ms : 0, periods: now.periods };
}

/** How long a turn can last before the player loses on time. */
export const turnLimit = ({ period }: TimeControl, left: TimeLeft): number => left.main + left.periods * period * 1000;

/** Each player's first turn is free, so nobody loses time before they have arrived. Counting is never timed. */
export const isTimed = (state: GameState): boolean => state.phase === 'play' && state.actions.length >= 2;

export const withTime = (clock: Clock, color: Color, left: TimeLeft): Clock => ({ ...clock, [color]: left, spent: 0 });
