import { whyIllegal, type GameState, type Point } from '@go-sensei/rules';
import type { Level } from './types.ts';

/**
 * A small Monte Carlo tree search with random playouts and AMAF statistics. It is not KataGo and is much
 * weaker, but it needs no download, so an offline opponent always exists.
 */
const EMPTY = 0;
const WALL = 3;

class Sim {
  readonly size: number;
  readonly w: number;
  cells: Uint8Array;
  ko = -1;
  private mark: Uint32Array;
  private stamp = 0;
  private stack: Int32Array;

  constructor(size: number) {
    this.size = size;
    this.w = size + 2;
    this.cells = new Uint8Array(this.w * this.w).fill(WALL);
    this.mark = new Uint32Array(this.w * this.w);
    this.stack = new Int32Array(this.w * this.w);
  }

  copy(from: Sim) {
    this.cells.set(from.cells);
    this.ko = from.ko;
  }

  at = (i: number) => (Math.floor(i / this.size) + 1) * this.w + (i % this.size) + 1;
  index = (p: number) => (Math.floor(p / this.w) - 1) * this.size + (p % this.w) - 1;

  private hasLiberty(p: number): boolean {
    const { cells, w, mark, stack } = this;
    const c = cells[p];
    const s = ++this.stamp;
    let n = 0;
    stack[n++] = p;
    mark[p] = s;
    while (n > 0) {
      const q = stack[--n]!;
      for (const d of [1, -1, w, -w]) {
        const r = q + d;
        if (cells[r] === EMPTY) return true;
        if (cells[r] === c && mark[r] !== s) {
          mark[r] = s;
          stack[n++] = r;
        }
      }
    }
    return false;
  }

  private remove(p: number): number {
    const c = this.cells[p];
    const todo = [p];
    this.cells[p] = EMPTY;
    for (let k = 0; k < todo.length; k++) {
      for (const d of [1, -1, this.w, -this.w]) {
        const r = todo[k]! + d;
        if (this.cells[r] === c) {
          this.cells[r] = EMPTY;
          todo.push(r);
        }
      }
    }
    return todo.length;
  }

  isEye(p: number, c: number): boolean {
    const { cells, w } = this;
    for (const d of [1, -1, w, -w]) if (cells[p + d] !== c && cells[p + d] !== WALL) return false;
    let bad = 0;
    let edge = 0;
    for (const d of [w + 1, w - 1, -w + 1, -w - 1]) {
      if (cells[p + d] === 3 - c) bad++;
      if (cells[p + d] === WALL) edge = 1;
    }
    return bad + edge < 2;
  }

  /** Plays if legal (simple ko only) and returns whether it did. */
  play(p: number, c: number): boolean {
    if (this.cells[p] !== EMPTY || p === this.ko) return false;
    const { cells, w } = this;
    cells[p] = c;
    let taken = 0;
    let where = -1;
    let friends = 0;
    for (const d of [1, -1, w, -w]) {
      const r = p + d;
      if (cells[r] === c) friends++;
      else if (cells[r] === 3 - c && !this.hasLiberty(r)) {
        taken += this.remove(r);
        where = r;
      }
    }
    if (taken === 0 && !this.hasLiberty(p)) {
      cells[p] = EMPTY;
      return false;
    }
    let libs = 0;
    for (const d of [1, -1, w, -w]) if (cells[p + d] === EMPTY) libs++;
    this.ko = taken === 1 && friends === 0 && libs === 1 ? where : -1;
    return true;
  }

  /** +1 Black, -1 White per point, once a playout has filled the board. */
  owner(p: number): number {
    const v = this.cells[p];
    if (v === 1) return 1;
    if (v === 2) return -1;
    let seen = 0;
    for (const d of [1, -1, this.w, -this.w]) if (this.cells[p + d] === 1 || this.cells[p + d] === 2) seen |= this.cells[p + d]!;
    return seen === 1 ? 1 : seen === 2 ? -1 : 0;
  }
}

interface Node { move: number; n: number; w: number; an: number; aw: number; kids: Node[] | null }
const node = (move: number): Node => ({ move, n: 0, w: 0, an: 0, aw: 0, kids: null });
const PASS = -1;

export const LIGHT_PLAYOUTS: Record<Level, number> = { 1: 60, 2: 250, 3: 1_000, 4: 4_000, 5: 15_000 };

export class LightSearch {
  readonly state: GameState;
  private random: () => number;
  private root: Sim;
  private sim: Sim;
  private tree = node(PASS);
  private toPlay: number;
  private points: number[];
  private bonus: number;
  /** Summed final ownership over all playouts. */
  readonly ownership: Float64Array;
  playouts = 0;

  constructor(state: GameState, random: () => number = Math.random) {
    this.state = state;
    this.random = random;
    const { size, komi, rules, handicap } = state.config;
    this.root = new Sim(size);
    this.sim = new Sim(size);
    state.board.forEach((c, i) => { this.root.cells[this.root.at(i)] = c; });
    if (state.koPoint !== null) this.root.ko = this.root.at(state.koPoint);
    this.toPlay = state.toPlay === 'B' ? 1 : 2;
    this.points = Array.from(state.board, (_, i) => this.root.at(i));
    this.ownership = new Float64Array(state.board.length);
    // Playouts are counted by area; under Japanese rules prisoners approximate the difference.
    this.bonus = -komi - (rules === 'chinese' ? handicap : 0);
  }

  run(count: number) {
    for (let k = 0; k < count; k++) this.once();
    this.playouts += count;
  }

  private expand(at: Node, sim: Sim, c: number) {
    const near = this.points.filter((p) => sim.cells[p] === EMPTY && !sim.isEye(p, c));
    at.kids = near.map(node);
    at.kids.push(node(PASS));
  }

  private pick(at: Node): Node {
    let best = at.kids![0]!;
    let top = -1;
    const log = Math.log(at.n + 1);
    for (const k of at.kids!) {
      const beta = k.an / (k.an + k.n + (k.an * k.n) / 300 + 1e-9);
      const q = k.n ? k.w / k.n : 0.5;
      const amaf = k.an ? k.aw / k.an : 0.55;
      const v = (1 - beta) * q + beta * amaf + (k.n ? 0.25 * Math.sqrt(log / k.n) : 0.3) + this.random() * 1e-4;
      if (v > top) {
        top = v;
        best = k;
      }
    }
    return best;
  }

  private once() {
    const { sim } = this;
    sim.copy(this.root);
    let c = this.toPlay;
    let at = this.tree;
    let passes = 0;
    const path = [at];
    const played: [number, number][] = [];
    while (passes < 2) {
      if (!at.kids) {
        if (at.n < 2 && at !== this.tree) break;
        this.expand(at, sim, c);
      }
      let kid = this.pick(at);
      while (kid.move !== PASS && !sim.play(kid.move, c)) {
        at.kids!.splice(at.kids!.indexOf(kid), 1);
        kid = this.pick(at);
      }
      if (kid.move === PASS) {
        passes++;
        sim.ko = -1;
      } else {
        passes = 0;
        played.push([kid.move, c]);
      }
      path.push(kid);
      at = kid;
      c = 3 - c;
      if (kid.n === 0) break;
    }
    this.playout(sim, c, played);
    let score = this.bonus;
    this.points.forEach((p, i) => {
      const o = sim.owner(p);
      score += o;
      this.ownership[i]! += o;
    });
    const blackWon = score > 0 ? 1 : 0;
    let side = this.toPlay;
    for (let k = 0; k < path.length; k++) {
      const nd = path[k]!;
      nd.n++;
      if (k > 0) nd.w += (3 - side === 1) === (blackWon === 1) ? 1 : 0;
      if (nd.kids && k < 4) {
        const first = new Set<number>();
        for (const [m, by] of played) if (by === side) first.add(m);
        const win = (side === 1) === (blackWon === 1) ? 1 : 0;
        for (const kid of nd.kids) {
          if (first.has(kid.move)) {
            kid.an++;
            kid.aw += win;
          }
        }
      }
      side = 3 - side;
    }
  }

  private playout(sim: Sim, c: number, played: [number, number][]) {
    const empties = this.points.filter((p) => sim.cells[p] === EMPTY);
    let passes = 0;
    const limit = this.points.length * 3;
    for (let k = 0; k < limit && passes < 2; k++) {
      let moved = false;
      let n = empties.length;
      while (n > 0) {
        const j = Math.floor(this.random() * n);
        const p = empties[j]!;
        n--;
        empties[j] = empties[n]!;
        empties[n] = p;
        if (sim.cells[p] === EMPTY && !sim.isEye(p, c) && sim.play(p, c)) {
          empties[n] = empties[empties.length - 1]!;
          empties.pop();
          played.push([p, c]);
          moved = true;
          break;
        }
      }
      // Captured points become empty again; refresh the list now and then rather than on every capture.
      if (!moved || k % 24 === 23) {
        empties.length = 0;
        for (const p of this.points) if (sim.cells[p] === EMPTY) empties.push(p);
      }
      passes = moved ? 0 : passes + 1;
      if (!moved) sim.ko = -1;
      c = 3 - c;
    }
  }

  best(): Point | 'pass' {
    const { size } = this.state.config;
    const kids = [...(this.tree.kids ?? [])].sort((a, b) => b.n - a.n);
    const pass = kids.find((k) => k.move === PASS);
    const rate = (k: Node) => (k.n ? k.w / k.n : 0);
    for (const k of kids) {
      if (k.move === PASS) continue;
      const i = this.root.index(k.move);
      const p = { x: i % size, y: Math.floor(i / size) };
      if (whyIllegal(this.state, p.x, p.y)) continue; // Superko is only known to the rules engine.
      const late = this.state.actions.length > size * size * 0.35 || this.state.passes > 0;
      // When nothing left on the board changes the outcome, end the game instead of filling territory.
      if (late && pass && pass.n > 0 && rate(pass) >= rate(k) - 0.01) return 'pass';
      return p;
    }
    return 'pass';
  }
}
