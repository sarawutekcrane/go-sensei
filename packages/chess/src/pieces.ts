import { other, type Side } from '@go-sensei/board';

/** Kinds of piece. A piece on the board is its kind, plus 8 for Black. Squares count from a8 to h1. */
export const KING = 1, QUEEN = 2, BISHOP = 3, KNIGHT = 4, ROOK = 5, PAWN = 6;
export const kindOf = (piece: number) => piece & 7;
export const sideOf = (piece: number): Side | null => (piece === 0 ? null : piece > 8 ? 1 : 0);
export const PROMOTIONS = [QUEEN, ROOK, BISHOP, KNIGHT] as const;

const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < 8 && y < 8 ? y * 8 + x : -1);
const steps = (all: readonly (readonly [number, number])[]) => Array.from({ length: 64 }, (_, i) => all.map(([dx, dy]) => at((i % 8) + dx, (i >> 3) + dy)).filter((t) => t >= 0));
const rays = (all: readonly (readonly [number, number])[]) => Array.from({ length: 64 }, (_, i) => all.map(([dx, dy]) => {
  const line: number[] = [];
  for (let x = (i % 8) + dx, y = (i >> 3) + dy; at(x, y) >= 0; x += dx, y += dy) line.push(at(x, y));
  return line;
}));
const STRAIGHT = [[0, 1], [0, -1], [1, 0], [-1, 0]] as const;
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const KING_STEPS = steps([...STRAIGHT, ...DIAGONAL]);
const KNIGHT_STEPS = steps([[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]);
const STRAIGHT_RAYS = rays(STRAIGHT);
const DIAGONAL_RAYS = rays(DIAGONAL);
const ahead = (side: Side) => (side === 0 ? -1 : 1);
const PAWN_ATTACKS = ([0, 1] as const).map((side) => steps([[-1, ahead(side)], [1, ahead(side)]]));

/** Rights to castle, one bit each: White king's side and queen's side, then Black's. */
export const ALL_CASTLES = 15;
/** Moving from or capturing on these squares ends a right. */
const KEEPS = Array.from({ length: 64 }, (_, i) => (({ 60: 12, 63: 14, 56: 13, 4: 3, 7: 11, 0: 7 }) as Record<number, number>)[i] ?? 15);

export interface Placement {
  cells: readonly number[];
  turn: Side;
  castles: number;
  /** The square a pawn has just passed over, or null. */
  passed: number | null;
}
export interface Move { from: number; to: number; promote: number }

export function attacked(cells: readonly number[], square: number, by: Side): boolean {
  const own = by * 8;
  if (KNIGHT_STEPS[square]!.some((t) => cells[t] === KNIGHT + own)) return true;
  if (KING_STEPS[square]!.some((t) => cells[t] === KING + own)) return true;
  if (PAWN_ATTACKS[other(by)]![square]!.some((t) => cells[t] === PAWN + own)) return true;
  const seen = (lines: readonly (readonly number[])[], kind: number) => lines.some((line) => {
    const p = cells[line.find((t) => cells[t] !== 0) ?? -1];
    return p === kind + own || p === QUEEN + own;
  });
  return seen(STRAIGHT_RAYS[square]!, ROOK) || seen(DIAGONAL_RAYS[square]!, BISHOP);
}
export const inCheck = (cells: readonly number[], side: Side) => attacked(cells, cells.indexOf(KING + side * 8), other(side));

/** The board after a move, with a castled rook and a pawn taken in passing. */
export function apply({ cells, castles, passed }: Placement, { from, to, promote }: Move): Placement & { taken: number } {
  const next = [...cells];
  const piece = cells[from]!;
  const side = sideOf(piece)!;
  let taken = cells[to]!;
  next[from] = 0;
  next[to] = promote ? promote + side * 8 : piece;
  if (kindOf(piece) === PAWN && to === passed) {
    const beside = to - ahead(side) * 8;
    taken = cells[beside]!;
    next[beside] = 0;
  }
  if (kindOf(piece) === KING && Math.abs(to - from) === 2) {
    const [rook, beside] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
    next[beside] = next[rook]!;
    next[rook] = 0;
  }
  return {
    cells: next, turn: other(side), castles: castles & KEEPS[from]! & KEEPS[to]!, taken,
    passed: kindOf(piece) === PAWN && Math.abs(to - from) === 16 ? (from + to) / 2 : null,
  };
}

function candidates({ cells, turn, castles, passed }: Placement): Move[] {
  const out: Move[] = [];
  const enemy = (p: number) => p !== 0 && sideOf(p) !== turn;
  for (let from = 0; from < 64; from++) {
    const piece = cells[from]!;
    if (sideOf(piece) !== turn) continue;
    const add = (to: number) => out.push({ from, to, promote: 0 });
    const slide = (lines: readonly (readonly number[])[]) => {
      for (const line of lines) {
        for (const to of line) {
          if (cells[to] === 0) add(to);
          else {
            if (enemy(cells[to]!)) add(to);
            break;
          }
        }
      }
    };
    switch (kindOf(piece)) {
      case PAWN: {
        const push = (to: number) => {
          if (to < 8 || to >= 56) for (const promote of PROMOTIONS) out.push({ from, to, promote });
          else add(to);
        };
        const one = from + ahead(turn) * 8;
        if (cells[one] === 0) {
          push(one);
          const two = one + ahead(turn) * 8;
          if (from >> 3 === (turn === 0 ? 6 : 1) && cells[two] === 0) add(two);
        }
        for (const to of PAWN_ATTACKS[turn]![from]!) if (enemy(cells[to]!) || to === passed) push(to);
        break;
      }
      case KNIGHT: for (const to of KNIGHT_STEPS[from]!) if (cells[to] === 0 || enemy(cells[to]!)) add(to); break;
      case BISHOP: slide(DIAGONAL_RAYS[from]!); break;
      case ROOK: slide(STRAIGHT_RAYS[from]!); break;
      case QUEEN: slide(DIAGONAL_RAYS[from]!); slide(STRAIGHT_RAYS[from]!); break;
      default: {
        for (const to of KING_STEPS[from]!) if (cells[to] === 0 || enemy(cells[to]!)) add(to);
        // The king may not castle out of, through or into check; the last is tested with every other move.
        const free = (...squares: number[]) => squares.every((s) => cells[s] === 0);
        const rights = castles >> (turn * 2);
        if ((rights & 3) === 0 || attacked(cells, from, other(turn))) break;
        if (rights & 1 && free(from + 1, from + 2) && !attacked(cells, from + 1, other(turn))) add(from + 2);
        if (rights & 2 && free(from - 1, from - 2, from - 3) && !attacked(cells, from - 1, other(turn))) add(from - 2);
      }
    }
  }
  return out;
}

export const legal = (p: Placement): Move[] => candidates(p).filter((m) => !inCheck(apply(p, m).cells, p.turn));

/** Reads the first fields of a FEN; used by tests. */
export function fromFen(fen: string): Placement {
  const [board, turn, castles, passed] = fen.split(' ') as [string, string, string, string];
  const cells = [...board.replaceAll('/', '').replace(/\d/g, (n) => ' '.repeat(Number(n)))].map((c) => (c === ' ' ? 0 : ' KQBNRP'.indexOf(c.toUpperCase()) + (c > 'Z' ? 8 : 0)));
  return { cells, turn: turn === 'w' ? 0 : 1, castles: ['K', 'Q', 'k', 'q'].reduce((n, c, i) => n | (castles.includes(c) ? 1 << i : 0), 0), passed: passed === '-' ? null : nameToSquare(passed) };
}
export const nameToSquare = (name: string) => 'abcdefgh'.indexOf(name[0]!) + (8 - Number(name[1])) * 8;
export const squareName = (s: number) => `${'abcdefgh'[s % 8]}${8 - (s >> 3)}`;
