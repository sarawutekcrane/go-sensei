import { other, type BoardGame, type Outcome, type Side } from '@go-sensei/board';

export const SIZE = 8;
/** 0 empty, 1 a disc of side 0 (black, moves first), 2 a disc of side 1 (white). */
export type Cells = readonly number[];
export const discOf = (s: Side) => s + 1;

export interface Position {
  cells: Cells;
  turn: Side;
  /** The other side had no legal move, so its turn was skipped. */
  skipped: boolean;
  last: number | null;
  /** Discs turned over by the last move. */
  flipped: readonly number[];
  over: boolean;
}

/** For each square, the squares in each of the eight directions, nearest first. */
export const RAYS: readonly (readonly (readonly number[])[])[] = Array.from({ length: 64 }, (_, at) => {
  const [x, y] = [at % SIZE, Math.floor(at / SIZE)];
  const rays: number[][] = [];
  for (const dy of [-1, 0, 1]) {
    for (const dx of [-1, 0, 1]) {
      if (dx === 0 && dy === 0) continue;
      const ray: number[] = [];
      for (let [a, b] = [x + dx, y + dy]; a >= 0 && b >= 0 && a < SIZE && b < SIZE; a += dx, b += dy) ray.push(b * SIZE + a);
      if (ray.length > 1) rays.push(ray); // A single square cannot hold a trapped disc and its other end.
    }
  }
  return rays;
});

/** The discs that `side` would turn over by playing at `at`. Empty when the move is not legal. */
export function flips(cells: ArrayLike<number>, side: Side, at: number): number[] {
  const out: number[] = [];
  if (cells[at] !== 0) return out;
  const mine = discOf(side);
  for (const ray of RAYS[at]!) {
    let n = 0;
    while (n < ray.length && cells[ray[n]!] === 3 - mine) n++;
    if (n > 0 && n < ray.length && cells[ray[n]!] === mine) for (let i = 0; i < n; i++) out.push(ray[i]!);
  }
  return out;
}

export function legalMoves(cells: ArrayLike<number>, side: Side): number[] {
  const out: number[] = [];
  for (let at = 0; at < 64; at++) if (cells[at] === 0 && flips(cells, side, at).length > 0) out.push(at);
  return out;
}
const canMove = (cells: Cells, side: Side) => legalMoves(cells, side).length > 0;

export const count = (cells: Cells): [number, number] => [cells.filter((c) => c === 1).length, cells.filter((c) => c === 2).length];

const START: Position = {
  cells: Array.from({ length: 64 }, (_, i) => (i === 28 || i === 35 ? 1 : i === 27 || i === 36 ? 2 : 0)),
  turn: 0, skipped: false, last: null, flipped: [], over: false,
};

/** Rules: docs/RULES.md. A player without a legal move is skipped, and the game ends when neither can move. */
export const othello: BoardGame<Position, number> = {
  start: () => START,
  turn: (p) => p.turn,
  play(p, at) {
    if (p.over) return null;
    const flipped = flips(p.cells, p.turn, at);
    if (flipped.length === 0) return null;
    const cells = [...p.cells];
    for (const i of [at, ...flipped]) cells[i] = discOf(p.turn);
    const next = other(p.turn);
    const skipped = !canMove(cells, next);
    const over = skipped && !canMove(cells, p.turn);
    return { cells, turn: skipped && !over ? p.turn : next, skipped: skipped && !over, last: at, flipped, over };
  },
  outcome(p): Outcome | null {
    if (!p.over) return null;
    const [black, white] = count(p.cells);
    return { winner: black === white ? null : black > white ? 0 : 1, reason: 'discs' };
  },
  readMove: (v) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < 64 ? (v as number) : null),
};

/** Usual names: a1 is the top left corner. */
export const squareName = (at: number) => `${'ABCDEFGH'[at % SIZE]}${Math.floor(at / SIZE) + 1}`;
