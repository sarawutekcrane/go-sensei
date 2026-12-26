import type { Side } from '@go-sensei/board';
import { RAYS, isKing, legalMoves, ownerOf, type Move, type Path, type Position } from './index.ts';

export type Level = 1 | 2 | 3 | 4 | 5;

/** An alpha-beta search written for this project. No free engine that plays Thai checkers was found. */
interface Plan {
  depth: number;
  /** Random error added to each move's value; a man is worth 100. */
  noise: number;
  /** Chance of any legal move at all. */
  slip: number;
  ms: number;
}
export const PLANS: Record<Level, Plan> = {
  1: { depth: 1, noise: 130, slip: 0.3, ms: 500 },
  2: { depth: 2, noise: 60, slip: 0.08, ms: 500 },
  3: { depth: 4, noise: 15, slip: 0, ms: 800 },
  4: { depth: 6, noise: 0, slip: 0, ms: 1200 },
  5: { depth: 40, noise: 0, slip: 0, ms: 1500 },
};

const WIN = 1_000_000;
const MAN = 100;
const KING = 290;

class OutOfTime extends Error {}

/** Random numbers for telling positions apart; made from a fixed seed so that games can be repeated in tests. */
const HASH = (() => {
  let s = 0x9e3779b9;
  const next = () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return s >>> 0;
  };
  return Array.from({ length: 64 * 5 }, () => [next(), next()] as const);
})();

/** One number for a position and the side to move. */
function keyOf(side: Side, cells: readonly number[]): number {
  let low: number = side;
  let high = 0;
  for (let i = 0; i < 64; i++) {
    const c = cells[i]!;
    if (c === 0) continue;
    const h = HASH[i * 5 + c]!;
    low ^= h[0];
    high ^= h[1];
  }
  return (low >>> 0) + (high & 0x1fffff) * 0x1_0000_0000;
}

interface Entry { depth: number; value: number; kind: 0 | 1 | 2; best: number }

class Search {
  private cells: number[];
  private nodes = 0;
  private until: number;
  private now: () => number;
  private table = new Map<number, Entry>();
  /** Positions of the game and of the current line, to see repetitions. */
  private line: number[];

  constructor(p: Position, ms: number, now: () => number) {
    this.cells = [...p.cells];
    this.now = now;
    this.until = now() + ms;
    this.line = p.seen.map((text) => keyOf(Number(text[0]) as Side, [...text.slice(1)].map(Number)));
  }

  /** The balance for `side`: material, progress of men, a guarded back row and control of the centre. */
  private value(side: Side): number {
    let v = 0;
    let men = 0;
    for (let i = 0; i < 64; i++) {
      const c = this.cells[i]!;
      if (!c) continue;
      const owner = ownerOf(c)!;
      const x = i % 8;
      const y = i >> 3;
      let one: number;
      if (isKing(c)) {
        one = KING;
        for (const ray of RAYS[i]!) for (const to of ray) { if (this.cells[to]) break; one += 2; }
      } else {
        const progress = owner === 0 ? 7 - y : y;
        one = MAN + progress * progress + (x >= 2 && x <= 5 ? 4 : 0) + (progress === 0 ? 14 : 0);
        men++;
      }
      v += owner === side ? one : -one;
    }
    // When ahead, trading pieces helps.
    return v + Math.sign(v) * Math.max(0, 16 - men);
  }

  private do(m: Move): number {
    const from = m.path[0]!;
    const to = m.path[m.path.length - 1]!;
    const piece = this.cells[from]!;
    this.cells[from] = 0;
    for (const at of m.taken) this.cells[at] = 0;
    this.cells[to] = !isKing(piece) && to >> 3 === (ownerOf(piece) === 0 ? 0 : 7) ? piece + 2 : piece;
    return piece;
  }
  private undo(m: Move, piece: number, taken: readonly number[]) {
    this.cells[m.path[m.path.length - 1]!] = 0;
    m.taken.forEach((at, i) => { this.cells[at] = taken[i]!; });
    this.cells[m.path[0]!] = piece;
  }

  private negamax(side: Side, depth: number, alpha: number, beta: number, ply: number): number {
    if ((++this.nodes & 511) === 0 && this.now() > this.until) throw new OutOfTime();
    const moves = legalMoves({ cells: this.cells, turn: side });
    if (moves.length === 0) return ply - WIN;
    const forced = moves[0]!.taken.length > 0;
    if (depth <= 0 && !forced) return this.value(side); // A capture that must be made is always played out.
    if (ply > 60) return this.value(side);
    const key = keyOf(side, this.cells);
    if (this.line.includes(key)) return 0;
    const known = this.table.get(key);
    if (known && known.depth >= depth && (known.kind === 0 || (known.kind === 1 ? known.value >= beta : known.value <= alpha))) return known.value;
    if (known && known.best < moves.length) moves.unshift(moves.splice(known.best, 1)[0]!);
    this.line.push(key);
    const low = alpha;
    let best = -Infinity;
    let at = 0;
    try {
      for (let i = 0; i < moves.length; i++) {
        const m = moves[i]!;
        const taken = m.taken.map((t) => this.cells[t]!);
        const piece = this.do(m);
        let v: number;
        try {
          v = -this.negamax(side === 0 ? 1 : 0, depth - (forced && moves.length === 1 ? 0 : 1), -beta, -alpha, ply + 1);
        } finally {
          this.undo(m, piece, taken);
        }
        if (v > best) {
          best = v;
          at = i;
        }
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
    } finally {
      this.line.pop();
    }
    // The stored index refers to the order in which the moves are generated.
    const index = known && known.best < moves.length ? (at === 0 ? known.best : at <= known.best ? at - 1 : at) : at;
    if (Math.abs(best) < WIN - 100 && this.table.size < 400_000) this.table.set(key, { depth, value: best, kind: best <= low ? 2 : best >= beta ? 1 : 0, best: index });
    return best;
  }

  best(side: Side, plan: Plan, random: () => number): Path {
    let moves = legalMoves({ cells: this.cells, turn: side });
    if (moves.length === 0) throw new Error('No legal move');
    if (moves.length === 1) return moves[0]!.path;
    if (random() < plan.slip) return moves[Math.floor(random() * moves.length)]!.path;
    // Equal moves are played in a different order each game.
    moves = moves.map((m) => ({ m, r: random() })).sort((a, b) => a.r - b.r).map((x) => x.m);
    const exact = plan.noise > 0;
    let found = moves[0]!;
    try {
      for (let depth = 1; depth <= plan.depth; depth++) {
        const values: { m: Move; v: number }[] = [];
        let alpha = -Infinity;
        for (const m of moves) {
          const taken = m.taken.map((t) => this.cells[t]!);
          const piece = this.do(m);
          let v: number;
          try {
            v = -this.negamax(side === 0 ? 1 : 0, depth - 1, -Infinity, exact ? Infinity : -alpha, 1);
          } finally {
            this.undo(m, piece, taken);
          }
          values.push({ m, v });
          if (v > alpha) {
            alpha = v;
            // An unfinished pass still helps when it has found something better than the last pass's move.
            if (!exact) found = m;
          }
        }
        values.sort((a, b) => b.v - a.v);
        moves = values.map((x) => x.m);
        found = (exact ? values.map((x) => ({ m: x.m, v: x.v + (random() * 2 - 1) * plan.noise })).sort((a, b) => b.v - a.v) : values)[0]!.m;
        if (Math.abs(values[0]!.v) > WIN - 100) break;
      }
    } catch (e) {
      if (!(e instanceof OutOfTime)) throw e;
    }
    return found.path;
  }
}

export function chooseMove(p: Position, level: Level, random: () => number = Math.random, now: () => number = () => performance.now()): Path {
  const plan = PLANS[level];
  return new Search(p, plan.ms, now).best(p.turn, plan, random);
}
