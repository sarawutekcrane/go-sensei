/** [Thai, English] */
export type Text = readonly [string, string];

/**
 * What makes an answer right. The unit tests recompute every accepted answer from this rule with the rules
 * engine, so a lesson cannot teach a move that does not do what the text says.
 */
export type Goal =
  | { kind: 'point' }
  /** Capture at least this many stones at once. */
  | { kind: 'capture'; stones: number }
  /** The chain at this point ends with at least this many liberties. */
  | { kind: 'liberties'; target: string; atLeast: number }
  /** The two points end up in one chain. */
  | { kind: 'connect'; a: string; b: string }
  /** Two separate enemy chains are in atari and at least one is lost whatever the reply. */
  | { kind: 'double-atari' }
  /** The enemy chain at this point can be captured by force, optionally within a number of black moves. */
  | { kind: 'kill'; target: string; within?: number }
  /** The player's chain at this point can no longer be captured by force. */
  | { kind: 'live'; target: string };

export interface Task {
  goal: Goal;
  /** Every accepted answer, as board labels. */
  answers: readonly string[];
  hint: Text;
  /** Shown after a right answer. */
  done: Text;
  /** Follow-up moves the learner can step through after playing the first accepted answer. */
  line?: readonly string[];
}

export interface Step {
  text: Text;
  /** Rows from the top; missing rows are empty. X black, O white. Black plays the task. */
  rows: readonly string[];
  /** Points to highlight. */
  marks?: readonly string[];
  task?: Task;
}

export interface Lesson { id: string; title: Text; steps: readonly Step[] }
export interface Puzzle extends Step { id: string; title: Text; task: Task }
