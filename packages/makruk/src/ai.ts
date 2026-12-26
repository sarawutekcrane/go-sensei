import { other, type Side } from '@go-sensei/board';
import { COUNT, STOP, mayCount, mayStop, strength, type Move, type Position } from './index.ts';
import { BIA, Board, KHON, KHUN, MA, MET, NGAI, RUEA, fromOf, takenOf, toOf } from './pieces.ts';

export type Level = 1 | 2 | 3 | 4 | 5;

/**
 * An alpha-beta search written for this project. Fairy-Stockfish plays Makruk, but its browser build needs
 * shared memory, which pages on GitHub Pages cannot use.
 */
interface Plan {
  depth: number;
  /** Random error added to each move's value; a Bia is worth 100. */
  noise: number;
  /** Chance of any legal move at all. */
  slip: number;
  ms: number;
}
export const PLANS: Record<Level, Plan> = {
  1: { depth: 1, noise: 150, slip: 0.25, ms: 500 },
  2: { depth: 1, noise: 50, slip: 0.05, ms: 500 },
  3: { depth: 2, noise: 15, slip: 0, ms: 800 },
  4: { depth: 4, noise: 0, slip: 0, ms: 1500 },
  5: { depth: 40, noise: 0, slip: 0, ms: 1800 },
};

const MATE = 1_000_000;
const WORTH = [0, 0, 170, 270, 310, 520, 100, 160];
class OutOfTime extends Error {}
interface Entry { depth: number; value: number; kind: 0 | 1 | 2; best: number }

/** Where pieces like to stand, for side 0. */
const PLACE = Array.from({ length: 8 }, (_, kind) => Array.from({ length: 64 }, (_, i) => {
  const x = i % 8;
  const y = i >> 3;
  const centre = 7 - Math.abs(2 * x - 7) / 2 - Math.abs(2 * y - 7) / 2;
  const ahead = 7 - y;
  switch (kind) {
    case BIA: return (ahead - 2) * 8 + (x >= 2 && x <= 5 ? 6 : 0);
    case MET: case NGAI: return centre * 3 + Math.min(ahead, 5) * 2;
    case KHON: return centre * 3 + Math.min(ahead, 4) * 3;
    case MA: return centre * 6;
    case RUEA: return centre + (ahead === 5 || ahead === 6 ? 12 : 0);
    default: return 0;
  }
}));

class Search {
  private nodes = 0;
  private until: number;
  private table = new Map<number, Entry>();
  private line: number[];
  private killers: number[] = [];
  private board: Board;
  private now: () => number;

  constructor(p: Position, ms: number, now: () => number) {
    this.board = new Board(p.cells);
    this.now = now;
    this.until = now() + ms;
    this.line = p.seen.map((text) => new Board([...text.slice(1)].map((c) => parseInt(c, 16))).key(Number(text[0]) as Side));
  }

  private value(side: Side): number {
    const { cells } = this.board;
    const sum = [0, 0];
    const khun = [0, 0];
    const army = [0, 0];
    for (let i = 0; i < 64; i++) {
      const p = cells[i]!;
      if (p === 0) continue;
      const s = p > 8 ? 1 : 0;
      const kind = p & 7;
      if (kind === KHUN) khun[s] = i;
      else army[s]! += WORTH[kind]!;
      sum[s]! += WORTH[kind]! + PLACE[kind]![s === 0 ? i : 63 - i]!;
    }
    for (const s of [0, 1]) {
      const [x, y] = [khun[s]! % 8, khun[s]! >> 3];
      const edge = Math.abs(2 * x - 7) + Math.abs(2 * y - 7); // 2 in the centre, 14 in a corner.
      if (army[s]! < 330 && army[1 - s]! > army[s]! + 300) {
        // Drive the weaker Khun to the edge and bring the own Khun near.
        const [a, b] = [khun[1 - s]! % 8, khun[1 - s]! >> 3];
        sum[1 - s]! += edge * 9 + (7 - Math.max(Math.abs(x - a), Math.abs(y - b))) * 10;
      } else if (army[1 - s]! > 900) sum[s]! += edge * 2;
    }
    return sum[side]! - sum[1 - side]!;
  }

  private tick() {
    if ((++this.nodes & 1023) === 0 && this.now() > this.until) throw new OutOfTime();
  }

  private sorted(moves: number[], first: number, ply: number): number[] {
    const { cells } = this.board;
    const score = (m: number) => (m === first ? 1e6 : takenOf(m) ? 1000 + WORTH[takenOf(m) & 7]! * 10 - WORTH[cells[fromOf(m)]! & 7]! : m === this.killers[ply] ? 900 : (cells[fromOf(m)]! & 7) === BIA ? 1 : 0);
    const scores = new Map(moves.map((m) => [m, score(m)]));
    return moves.sort((a, b) => scores.get(b)! - scores.get(a)!);
  }

  /** Plays captures out, so that a value is not taken in the middle of an exchange. */
  private quiet(side: Side, alpha: number, beta: number, left: number): number {
    this.tick();
    const { board } = this;
    let best = this.value(side);
    if (best >= beta || left === 0) return best;
    if (best > alpha) alpha = best;
    for (const m of this.sorted(board.moves(side, true), 0, -1)) {
      const piece = board.do(m);
      if (board.inCheck(side)) {
        board.undo(m, piece);
        continue;
      }
      let v: number;
      try {
        v = -this.quiet(other(side), -beta, -alpha, left - 1);
      } finally {
        board.undo(m, piece);
      }
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  private negamax(side: Side, depth: number, alpha: number, beta: number, ply: number): number {
    this.tick();
    const { board } = this;
    const key = board.key(side);
    if (this.line.includes(key)) return 0;
    const check = board.inCheck(side);
    if (check && ply < 40) depth++;
    if (depth <= 0) return this.quiet(side, alpha, beta, 8);
    const known = this.table.get(key);
    if (known && known.depth >= depth && (known.kind === 0 || (known.kind === 1 ? known.value >= beta : known.value <= alpha))) return known.value;
    const low = alpha;
    let best = -Infinity;
    let move = 0;
    this.line.push(key);
    try {
      let n = 0;
      for (const m of this.sorted(board.moves(side), known?.best ?? 0, ply)) {
        const piece = board.do(m);
        if (board.inCheck(side)) {
          board.undo(m, piece);
          continue;
        }
        let v: number;
        try {
          // Later quiet moves are first looked at less deeply, and again in full if they turn out well.
          const less = n >= 5 && depth >= 3 && !check && !takenOf(m) ? 1 : 0;
          v = n === 0 ? -this.negamax(other(side), depth - 1, -beta, -alpha, ply + 1) : -this.negamax(other(side), depth - 1 - less, -alpha - 1, -alpha, ply + 1);
          if (n > 0 && v > alpha && (less || v < beta)) v = -this.negamax(other(side), depth - 1, -beta, -alpha, ply + 1);
        } finally {
          board.undo(m, piece);
        }
        n++;
        if (v > best) {
          best = v;
          move = m;
        }
        if (v > alpha) alpha = v;
        if (alpha >= beta) {
          if (!takenOf(m)) this.killers[ply] = m;
          break;
        }
      }
    } finally {
      this.line.pop();
    }
    if (best === -Infinity) return check ? ply - MATE : 0;
    if (Math.abs(best) < MATE - 200 && this.table.size < 400_000) this.table.set(key, { depth, value: best, kind: best <= low ? 2 : best >= beta ? 1 : 0, best: move });
    return best;
  }

  best(side: Side, plan: Plan, random: () => number): Move {
    const { board } = this;
    const out = (m: number): Move => [fromOf(m), toOf(m)];
    let moves = board.legal(side);
    if (moves.length === 0) throw new Error('No legal move');
    if (moves.length === 1) return out(moves[0]!);
    if (random() < plan.slip) return out(moves[Math.floor(random() * moves.length)]!);
    moves = moves.map((m) => ({ m, r: random() })).sort((a, b) => a.r - b.r).map((x) => x.m);
    const exact = plan.noise > 0;
    let found = moves[0]!;
    try {
      for (let depth = 1; depth <= plan.depth; depth++) {
        const values: { m: number; v: number }[] = [];
        let alpha = -Infinity;
        for (const m of moves) {
          const piece = board.do(m);
          let v: number;
          try {
            v = -this.negamax(other(side), depth - 1, -Infinity, exact ? Infinity : -alpha, 1);
          } finally {
            board.undo(m, piece);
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
        if (Math.abs(values[0]!.v) > MATE - 200) break;
      }
    } catch (e) {
      if (!(e instanceof OutOfTime)) throw e;
    }
    return out(found);
  }
}

export function chooseMove(p: Position, level: Level, random: () => number = Math.random, now: () => number = () => performance.now()): Move {
  const behind = strength(p.cells, other(p.turn)) - strength(p.cells, p.turn);
  if (mayCount(p) && behind >= 1.5) return COUNT;
  if (mayStop(p) && behind < 0) return STOP;
  return new Search(p, PLANS[level].ms, now).best(p.turn, PLANS[level], random);
}
