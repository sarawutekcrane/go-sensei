import { other, type Side } from '@go-sensei/board';

/** Kinds of piece. A promoted Bia moves like the Met but is shown differently. A piece on the board is its kind, plus 8 for side 1. */
export const KHUN = 1, MET = 2, KHON = 3, MA = 4, RUEA = 5, BIA = 6, NGAI = 7;
export const kindOf = (piece: number) => piece & 7;
export const sideOf = (piece: number): Side | null => (piece === 0 ? null : piece > 8 ? 1 : 0);
/** Squares count from the top left. Side 0 starts at the bottom and moves up. */
export const forward = (side: Side) => (side === 0 ? -1 : 1);
/** The row on which a Bia is promoted: the one where the other side's Bia started. */
export const promotionRow = (side: Side) => (side === 0 ? 2 : 5);

const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < 8 && y < 8 ? y * 8 + x : -1);
const table = (steps: (side: Side) => readonly (readonly [number, number])[]) =>
  ([0, 1] as const).map((side) => Array.from({ length: 64 }, (_, i) => steps(side).map(([dx, dy]) => at((i % 8) + dx, (i >> 3) + dy)).filter((t) => t >= 0)));
const DIAGONAL = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const;
const met = table(() => DIAGONAL);
const none = table(() => []);

/** Squares a piece reaches in one step, by kind, side and square. The Bia is listed with the squares it attacks. */
export const STEPS = [none,
  table(() => [...DIAGONAL, [0, 1], [0, -1], [1, 0], [-1, 0]]), met,
  table((side) => [...DIAGONAL, [0, forward(side)]]),
  table(() => KNIGHT), none,
  table((side) => [[-1, forward(side)], [1, forward(side)]]), met,
];
/** From where a Khon attacks a square: the opposite of its own steps. */
const KHON_FROM = ([0, 1] as const).map((side) => STEPS[KHON]![other(side)]!);
export const LINES = Array.from({ length: 64 }, (_, i) => ([[0, 1], [0, -1], [1, 0], [-1, 0]] as const).map(([dx, dy]) => {
  const line: number[] = [];
  for (let x = (i % 8) + dx, y = (i >> 3) + dy; at(x, y) >= 0; x += dx, y += dy) line.push(at(x, y));
  return line;
}));

const HASH = (() => {
  let s = 0x2545f491;
  const next = () => {
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    return s;
  };
  return Array.from({ length: 64 * 16 }, () => [next(), next()] as const);
})();

/** A move inside the engine: from, to, and the piece that was taken. */
export const fromOf = (m: number) => m & 63;
export const toOf = (m: number) => (m >> 6) & 63;
export const takenOf = (m: number) => m >> 12;

/** A board that plays and takes back moves quickly. The rules and the AI both use it. */
export class Board {
  readonly cells: Int8Array;
  private khun: [number, number];
  private low = 0;
  private high = 0;

  constructor(cells: ArrayLike<number>) {
    this.cells = Int8Array.from(cells);
    this.khun = [this.cells.indexOf(KHUN), this.cells.indexOf(KHUN + 8)];
    this.cells.forEach((p, i) => p && this.flip(p, i));
  }

  private flip(piece: number, i: number) {
    const h = HASH[i * 16 + piece]!;
    this.low ^= h[0];
    this.high ^= h[1];
  }
  key(side: Side) {
    return ((this.low ^ side) >>> 0) + (this.high & 0x1fffff) * 0x1_0000_0000;
  }

  attacked(square: number, by: Side): boolean {
    const { cells } = this;
    const own = by * 8;
    for (const t of STEPS[KHUN]![0]![square]!) if (cells[t] === KHUN + own) return true;
    for (const t of met[0]![square]!) if (cells[t] === MET + own || cells[t] === NGAI + own) return true;
    for (const t of KHON_FROM[by]![square]!) if (cells[t] === KHON + own) return true;
    for (const t of STEPS[BIA]![other(by)]![square]!) if (cells[t] === BIA + own) return true;
    for (const t of STEPS[MA]![0]![square]!) if (cells[t] === MA + own) return true;
    for (const line of LINES[square]!) {
      for (const t of line) {
        if (cells[t] === 0) continue;
        if (cells[t] === RUEA + own) return true;
        break;
      }
    }
    return false;
  }
  inCheck(side: Side) {
    return this.attacked(this.khun[side], other(side));
  }

  /** Moves by the way each piece goes, without asking whether the own Khun is left in check. */
  moves(side: Side, capturesOnly = false): number[] {
    const { cells } = this;
    const out: number[] = [];
    for (let i = 0; i < 64; i++) {
      const piece = cells[i]!;
      if (piece === 0 || (piece > 8) !== (side === 1)) continue;
      const kind = piece & 7;
      if (kind === RUEA) {
        for (const line of LINES[i]!) {
          for (const t of line) {
            const p = cells[t]!;
            if (p === 0) {
              if (!capturesOnly) out.push(i | (t << 6));
              continue;
            }
            if ((p > 8) !== (side === 1)) out.push(i | (t << 6) | (p << 12));
            break;
          }
        }
        continue;
      }
      if (kind === BIA && !capturesOnly) {
        const t = i + forward(side) * 8;
        if (cells[t] === 0) out.push(i | (t << 6));
      }
      for (const t of STEPS[kind]![side]![i]!) {
        const p = cells[t]!;
        if (p === 0 ? !capturesOnly && kind !== BIA : (p > 8) !== (side === 1)) out.push(i | (t << 6) | (p << 12));
      }
    }
    return out;
  }

  /** Plays a move and returns the piece that moved, as it was. */
  do(m: number): number {
    const from = fromOf(m);
    const to = toOf(m);
    const piece = this.cells[from]!;
    const side: Side = piece > 8 ? 1 : 0;
    const after = (piece & 7) === BIA && to >> 3 === promotionRow(side) ? piece + 1 : piece;
    if (takenOf(m)) this.flip(takenOf(m), to);
    this.flip(piece, from);
    this.flip(after, to);
    this.cells[from] = 0;
    this.cells[to] = after;
    if ((piece & 7) === KHUN) this.khun[side] = to;
    return piece;
  }
  undo(m: number, piece: number) {
    const from = fromOf(m);
    const to = toOf(m);
    this.flip(this.cells[to]!, to);
    this.flip(piece, from);
    if (takenOf(m)) this.flip(takenOf(m), to);
    this.cells[from] = piece;
    this.cells[to] = takenOf(m);
    if ((piece & 7) === KHUN) this.khun[piece > 8 ? 1 : 0] = from;
  }

  legal(side: Side): number[] {
    return this.moves(side).filter((m) => {
      const piece = this.do(m);
      const ok = !this.inCheck(side);
      this.undo(m, piece);
      return ok;
    });
  }
}
