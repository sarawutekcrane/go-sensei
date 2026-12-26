/** The side that moves first is 0. Which player has which side is decided outside the rules. */
export type Side = 0 | 1;
export const other = (s: Side): Side => (s === 0 ? 1 : 0);

/** How the rules ended a game. A null winner is a draw. */
export interface Outcome { winner: Side | null; reason: string }

/** The rules of one two-player board game. Everything is pure, so the server and both players always agree. */
export interface BoardGame<S, M> {
  /** Whether players may agree to a draw. */
  drawOffers?: true;
  start(): S;
  turn(state: S): Side;
  /** The next position, or null if the move is not legal. */
  play(state: S, move: M): S | null;
  outcome(state: S): Outcome | null;
  /** Whether a side could still win. If not, the game is drawn when the other side runs out of time. */
  canWin?(state: S, side: Side): boolean;
  /** Reads a move from an untrusted source; anything unexpected gives null. */
  readMove(value: unknown): M | null;
}

/** Any way a game can end: by the rules, or because a player resigned, ran out of time or left. */
export interface Result { winner: Side | null; reason: string }

/** The result when the side to move has run out of time. */
export function outOfTime<S, M>(game: BoardGame<S, M>, state: S): Result {
  const winner = other(game.turn(state));
  return game.canWin?.(state, winner) === false ? { winner: null, reason: 'time-draw' } : { winner, reason: 'time' };
}

export class IllegalMove extends Error {}

/** Every position of a game, from the start to the last move. */
export function positions<S, M>(game: BoardGame<S, M>, moves: readonly M[]): S[] {
  const out = [game.start()];
  for (const m of moves) {
    const next = game.play(out[out.length - 1]!, m);
    if (!next) throw new IllegalMove(`Move ${out.length} is not legal`);
    out.push(next);
  }
  return out;
}

/** How many moves remain after taking back everything since `side` last moved, or null if it has not moved. */
export function undoLength<S, M>(game: BoardGame<S, M>, states: readonly S[], side: Side): number | null {
  for (let n = states.length - 2; n >= 0; n--) if (game.turn(states[n]!) === side) return n;
  return null;
}
