export type Color = 'B' | 'W';
export type BoardSize = 9 | 13 | 19;
export type RuleSet = 'chinese' | 'japanese';

export interface Point { x: number; y: number }

/** Main time, then byo-yomi: `periods` periods of `period` seconds, each kept if the move comes in time. */
export interface TimeControl { main: number; periods: number; period: number }

export interface GameConfig {
  size: BoardSize;
  rules: RuleSet;
  komi: number;
  /** 0 = even game; otherwise 2..maxHandicap(size) fixed stones, White moves first. */
  handicap: number;
  /** Absent when the game is not timed. */
  time?: TimeControl;
}

/** A game is fully described by its config plus this ordered list. */
export type Action =
  | { type: 'play'; color: Color; x: number; y: number }
  | { type: 'pass'; color: Color }
  /** Scoring was disputed: play continues from the same position. */
  | { type: 'resume' };

export type IllegalReason = 'off-board' | 'occupied' | 'suicide' | 'ko' | 'superko' | 'wrong-turn' | 'not-playing';

export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;
export type Cell = 0 | 1 | 2;

export interface GameState {
  config: GameConfig;
  /** Row-major, index = y * size + x, y = 0 is the top row. */
  board: Uint8Array;
  toPlay: Color;
  phase: 'play' | 'scoring';
  actions: readonly Action[];
  /** Stones captured BY each colour. */
  captures: { B: number; W: number };
  lastMove: Point | null;
  /** Japanese simple ko: the point that may not be retaken immediately. */
  koPoint: number | null;
  passes: number;
  /** Every whole-board position so far. */
  positions: ReadonlySet<string>;
  /** Position + side to move, used to detect Japanese long-cycle repetition. */
  situations: ReadonlySet<string>;
  /** Japanese rules: the current position repeats an earlier one, so players may agree on "no result". */
  repetition: boolean;
}
