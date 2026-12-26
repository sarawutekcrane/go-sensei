import type { Side } from '@go-sensei/board';
import { RAYS, legalMoves, type Cells } from './index.ts';

export type Level = 1 | 2 | 3 | 4 | 5;

/**
 * An alpha-beta search written for this project. No free Othello engine was available as a ready browser package:
 * Edax and Egaroucid are GPL programs that would have to be compiled here, with large evaluation files.
 */
interface Plan {
  depth: number;
  /** Plays the rest perfectly once this few squares are empty. */
  solve: number;
  /** Random error added to each move's value, in the units of the evaluation. */
  noise: number;
  /** Chance of any legal move at all. */
  slip: number;
  ms: number;
}
export const PLANS: Record<Level, Plan> = {
  1: { depth: 1, solve: 0, noise: 90, slip: 0.35, ms: 500 },
  2: { depth: 1, solve: 2, noise: 35, slip: 0.08, ms: 500 },
  3: { depth: 3, solve: 6, noise: 12, slip: 0, ms: 800 },
  4: { depth: 5, solve: 10, noise: 0, slip: 0, ms: 1200 },
  5: { depth: 12, solve: 14, noise: 0, slip: 0, ms: 1500 },
};

const WIN = 1_000_000;
/** Corners are never lost; the squares next to an empty corner usually give it away. */
const CORNERS = [
  { corner: 0, c: [1, 8], x: 9 }, { corner: 7, c: [6, 15], x: 14 },
  { corner: 56, c: [48, 57], x: 49 }, { corner: 63, c: [55, 62], x: 54 },
];
const VALUE = [100, -20, 10, 5, 5, 10, -20, 100];
/** Which squares to try first: corners, then edges and centre, squares beside corners last. */
const ORDER = Array.from({ length: 64 }, (_, i) => i).sort((a, b) => rank(b) - rank(a));
function rank(i: number) {
  const [x, y] = [i % 8, i >> 3];
  return VALUE[x]! + VALUE[y]! - (CORNERS.some((k) => k.x === i) ? 60 : 0);
}
const NEXT_TO = RAYS.map((_, i) => {
  const [x, y] = [i % 8, i >> 3];
  return Array.from({ length: 64 }, (__, j) => j).filter((j) => j !== i && Math.abs((j % 8) - x) <= 1 && Math.abs((j >> 3) - y) <= 1);
});

class OutOfTime extends Error {}

class Search {
  private cells: Int8Array;
  private nodes = 0;
  private until: number;
  private now: () => number;
  /** Squares turned over on the current line of play. */
  private stack = new Int8Array(64 * 32);
  private top = 0;

  constructor(cells: Cells, ms: number, now: () => number) {
    this.cells = Int8Array.from(cells);
    this.now = now;
    this.until = now() + ms;
  }

  /** Plays the move and returns how many discs turned over, or 0 if it is not legal. */
  private put(at: number, me: number): number {
    const { cells, stack } = this;
    const from = this.top;
    const rays = RAYS[at]!;
    for (let r = 0; r < rays.length; r++) {
      const ray = rays[r]!;
      let n = 0;
      while (n < ray.length && cells[ray[n]!] === 3 - me) n++;
      if (n > 0 && n < ray.length && cells[ray[n]!] === me) for (let i = 0; i < n; i++) stack[this.top++] = ray[i]!;
    }
    if (this.top === from) return 0;
    for (let i = from; i < this.top; i++) cells[stack[i]!] = me;
    cells[at] = me;
    return this.top - from;
  }
  private take(at: number, me: number, turned: number) {
    this.cells[at] = 0;
    for (let i = 0; i < turned; i++) this.cells[this.stack[--this.top]!] = 3 - me;
  }

  private canPlay(at: number, me: number): boolean {
    const { cells } = this;
    const rays = RAYS[at]!;
    for (let r = 0; r < rays.length; r++) {
      const ray = rays[r]!;
      let n = 0;
      while (n < ray.length && cells[ray[n]!] === 3 - me) n++;
      if (n > 0 && n < ray.length && cells[ray[n]!] === me) return true;
    }
    return false;
  }
  private mobility(me: number): number {
    let n = 0;
    for (let i = 0; i < 64; i++) if (this.cells[i] === 0 && this.canPlay(i, me)) n++;
    return n;
  }
  private margin(me: number): number {
    let n = 0;
    for (let i = 0; i < 64; i++) if (this.cells[i] !== 0) n += this.cells[i] === me ? 1 : -1;
    return n;
  }

  /** Good positions have more choices, corners, and few discs next to empty squares. Disc count matters only late. */
  private evaluate(me: number): number {
    const { cells } = this;
    let empty = 0;
    let discs = 0;
    let open = 0;
    for (let i = 0; i < 64; i++) {
      const c = cells[i]!;
      if (c === 0) empty++;
      else {
        const sign = c === me ? 1 : -1;
        discs += sign;
        const near = NEXT_TO[i]!;
        for (let k = 0; k < near.length; k++) {
          if (cells[near[k]!] === 0) {
            open += sign;
            break;
          }
        }
      }
    }
    let corners = 0;
    for (const { corner, c, x } of CORNERS) {
      const owner = cells[corner]!;
      if (owner !== 0) {
        corners += owner === me ? 100 : -100;
        // Discs along the edge from an owned corner are safe too.
        for (const step of [c[0]! - corner, c[1]! - corner]) for (let i = 1, at = corner + step; i < 7 && cells[at] === owner; i++, at += step) corners += owner === me ? 14 : -14;
      } else {
        for (const at of c) if (cells[at] !== 0) corners += cells[at] === me ? -22 : 22;
        if (cells[x] !== 0) corners += cells[x] === me ? -45 : 45;
      }
    }
    const [mine, theirs] = [this.mobility(me), this.mobility(3 - me)];
    const choice = (100 * (mine - theirs)) / (mine + theirs + 2);
    return corners + choice * 1.1 - open * 4 + (empty < 14 ? discs * (14 - empty) * 0.5 : 0);
  }

  private tick() {
    if ((++this.nodes & 1023) === 0 && this.now() > this.until) throw new OutOfTime();
  }

  private negamax(me: number, depth: number, alpha: number, beta: number, passed: boolean): number {
    this.tick();
    if (depth === 0) return this.evaluate(me);
    let best = -Infinity;
    for (let k = 0; k < 64; k++) {
      const at = ORDER[k]!;
      if (this.cells[at] !== 0) continue;
      const turned = this.put(at, me);
      if (turned === 0) continue;
      let v: number;
      try {
        v = -this.negamax(3 - me, depth - 1, -beta, -alpha, false);
      } finally {
        this.take(at, me, turned);
      }
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) return best;
    }
    if (best !== -Infinity) return best;
    if (passed) return Math.sign(this.margin(me)) * WIN + this.margin(me) * 1000;
    return -this.negamax(3 - me, depth, -beta, -alpha, true);
  }

  /** The exact final disc difference with best play. Tries first the moves that leave the other side fewest choices. */
  private solve(me: number, empty: number, alpha: number, beta: number, passed: boolean): number {
    this.tick();
    if (empty === 0) return this.margin(me);
    const moves: { at: number; score: number }[] = [];
    for (let k = 0; k < 64; k++) {
      const at = ORDER[k]!;
      if (this.cells[at] !== 0) continue;
      if (empty <= 5) {
        if (this.canPlay(at, me)) moves.push({ at, score: 0 });
        continue;
      }
      const turned = this.put(at, me);
      if (turned === 0) continue;
      moves.push({ at, score: this.mobility(3 - me) * 4 - rank(at) / 20 });
      this.take(at, me, turned);
    }
    if (moves.length === 0) return passed ? this.margin(me) : -this.solve(3 - me, empty, -beta, -alpha, true);
    if (empty > 5) moves.sort((a, b) => a.score - b.score);
    let best = -65;
    for (const { at } of moves) {
      const turned = this.put(at, me);
      let v: number;
      try {
        v = -this.solve(3 - me, empty - 1, -beta, -alpha, false);
      } finally {
        this.take(at, me, turned);
      }
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  /** Values every root move. Returns null when time ran out before all of them were done. */
  private root(moves: readonly number[], me: number, value: (alpha: number) => number, exact: boolean): { at: number; v: number }[] | null {
    const out: { at: number; v: number }[] = [];
    let alpha = -Infinity;
    try {
      for (const at of moves) {
        const turned = this.put(at, me);
        try {
          const v = -value(exact ? -Infinity : alpha);
          out.push({ at, v });
          if (v > alpha) alpha = v;
        } finally {
          this.take(at, me, turned);
        }
      }
    } catch (e) {
      if (e instanceof OutOfTime) return null;
      throw e;
    }
    return out.sort((a, b) => b.v - a.v);
  }

  best(side: Side, plan: Plan, random: () => number): number {
    const me = side + 1;
    let moves = legalMoves(this.cells, side);
    if (moves.length === 0) throw new Error('No legal move');
    if (moves.length === 1) return moves[0]!;
    if (random() < plan.slip) return moves[Math.floor(random() * moves.length)]!;
    moves.sort((a, b) => rank(b) - rank(a));

    // Noisy levels need a true value for every move, so they search without narrowing the window.
    const exact = plan.noise > 0;
    let found = moves[0]!;
    const empty = this.cells.filter((c) => c === 0).length;
    const deepen = (until: number) => {
      for (let depth = 1; depth <= until; depth++) {
        const values = this.root(moves, me, (alpha) => this.negamax(3 - me, depth - 1, -Infinity, exact ? Infinity : -alpha, false), exact);
        if (!values) return;
        const noisy = exact ? values.map(({ at, v }) => ({ at, v: v + (random() * 2 - 1) * plan.noise })).sort((a, b) => b.v - a.v) : values;
        found = noisy[0]!.at;
        moves = values.map((x) => x.at); // The next, deeper pass starts with the best moves.
      }
    };
    if (empty <= plan.solve) {
      deepen(Math.min(4, plan.depth)); // Something to fall back on, and a good order.
      const end = this.until;
      this.until = this.now() + plan.ms * 0.7; // If the end is still too far away, the rest goes to a normal search.
      const solved = this.root(moves, me, (alpha) => this.solve(3 - me, empty - 1, -65, Math.min(65, -alpha), false), false);
      if (solved) return solved[0]!.at;
      this.until = Math.max(end, this.now() + plan.ms * 0.3);
    }
    deepen(Math.min(plan.depth, empty));
    return found;
  }
}

export function chooseMove(cells: Cells, side: Side, level: Level, random: () => number = Math.random, now: () => number = () => performance.now()): number {
  const plan = PLANS[level];
  return new Search(cells, plan.ms, now).best(side, plan, random);
}
