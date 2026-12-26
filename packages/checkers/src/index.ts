import { other, type BoardGame, type Outcome, type Side } from '@go-sensei/board';

/** 0 empty; a man is 1 (side 0) or 2 (side 1), a king 3 or 4. Squares count from the top left; side 0 starts at the bottom. */
export type Cells = readonly number[];
export const ownerOf = (piece: number): Side | null => (piece === 0 ? null : ((piece - 1) % 2) as Side);
export const isKing = (piece: number) => piece > 2;

/** The squares a piece visits, from where it stands to where it stops. Every stop after a jump is listed. */
export type Path = readonly number[];

export interface Position {
  cells: Cells;
  turn: Side;
  last: Path | null;
  /** Pieces the last move took. */
  taken: readonly number[];
  /** Moves in a row, by both sides together, without a capture or a move of a man. */
  quiet: number;
  /** Positions since the last capture or move of a man. Older ones cannot come back. */
  seen: readonly string[];
  over: Outcome | null;
}

/** Diagonal steps: up left, up right, down left, down right. Side 0 moves up. */
const STEPS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
/** For each square and direction, the squares in that direction, nearest first. */
export const RAYS: readonly (readonly (readonly number[])[])[] = Array.from({ length: 64 }, (_, at) => STEPS.map(([dx, dy]) => {
  const ray: number[] = [];
  for (let x = (at % 8) + dx, y = (at >> 3) + dy; x >= 0 && y >= 0 && x < 8 && y < 8; x += dx, y += dy) ray.push(y * 8 + x);
  return ray;
}));
const FORWARD: readonly (readonly number[])[] = [[0, 1], [2, 3]];
const ALL = [0, 1, 2, 3];
const lastRow = (side: Side) => (side === 0 ? 0 : 7);

/** The jump from `at` in one direction, or null. A king may fly up to the piece, but always stops right behind it. */
export function jump(cells: ArrayLike<number>, at: number, direction: number, king: boolean, side: Side): { over: number; to: number } | null {
  const ray = RAYS[at]![direction]!;
  let n = 0;
  if (king) while (n < ray.length && cells[ray[n]!] === 0) n++;
  const over = ray[n];
  const to = ray[n + 1];
  if (over === undefined || to === undefined || cells[to] !== 0) return null;
  return ownerOf(cells[over]!) === other(side) ? { over, to } : null;
}

export interface Move { path: Path; taken: readonly number[] }

/** Every way a piece can go on capturing. A captured piece leaves the board at once, so a king may pass its square again. */
function captures(cells: number[], at: number, piece: number, path: readonly number[], taken: readonly number[], out: Move[]) {
  const side = ownerOf(piece)!;
  let more = false;
  // A man that reaches the last row stops there, because men capture only forwards.
  for (const d of isKing(piece) ? ALL : FORWARD[side]!) {
    const j = jump(cells, at, d, isKing(piece), side);
    if (!j) continue;
    more = true;
    const gone = cells[j.over]!;
    cells[j.over] = 0;
    captures(cells, j.to, piece, [...path, j.to], [...taken, j.over], out);
    cells[j.over] = gone;
  }
  if (!more && taken.length > 0) out.push({ path, taken });
}

/** Capturing is compulsory and goes on as long as possible, but the player chooses which way. */
export function legalMoves(position: Pick<Position, 'cells' | 'turn'>): Move[] {
  const { turn } = position;
  const cells = [...position.cells];
  const jumps: Move[] = [];
  const steps: Move[] = [];
  for (let at = 0; at < 64; at++) {
    const piece = cells[at]!;
    if (ownerOf(piece) !== turn) continue;
    cells[at] = 0; // A king may come back over the square it started from.
    captures(cells, at, piece, [at], [], jumps);
    cells[at] = piece;
    if (jumps.length > 0) continue;
    for (const d of isKing(piece) ? ALL : FORWARD[turn]!) {
      for (const to of RAYS[at]![d]!) {
        if (cells[to] !== 0) break;
        steps.push({ path: [at, to], taken: [] });
        if (!isKing(piece)) break;
      }
    }
  }
  return jumps.length > 0 ? jumps : steps;
}

/** Both sides together: 40 moves each without a capture or a move of a man. */
export const QUIET_LIMIT = 80;

const START: Position = {
  cells: Array.from({ length: 64 }, (_, i) => (((i % 8) + (i >> 3)) % 2 === 0 ? 0 : i < 16 ? 2 : i >= 48 ? 1 : 0)),
  turn: 0, last: null, taken: [], quiet: 0, seen: [], over: null,
};

/** Rules and their sources: docs/RULES.md. */
export const checkers: BoardGame<Position, Path> = {
  drawOffers: true,
  start: () => START,
  turn: (p) => p.turn,
  play(p, path) {
    if (p.over) return null;
    const move = legalMoves(p).find((m) => m.path.length === path.length && m.path.every((at, i) => at === path[i]));
    if (!move) return null;
    const from = path[0]!;
    const to = path[path.length - 1]!;
    const piece = p.cells[from]!;
    const cells = [...p.cells];
    cells[from] = 0;
    for (const at of move.taken) cells[at] = 0;
    cells[to] = !isKing(piece) && to >> 3 === lastRow(p.turn) ? piece + 2 : piece;
    const turn = other(p.turn);
    const settled = move.taken.length > 0 || !isKing(piece);
    const quiet = settled ? 0 : p.quiet + 1;
    const key = `${turn}${cells.join('')}`;
    const seen = settled ? [key] : [...p.seen, key];
    let over: Outcome | null = null;
    if (legalMoves({ cells, turn }).length === 0) over = { winner: p.turn, reason: cells.some((c) => ownerOf(c) === turn) ? 'no-move' : 'no-pieces' };
    else if (seen.filter((k) => k === key).length >= 3) over = { winner: null, reason: 'repetition' };
    else if (quiet >= QUIET_LIMIT) over = { winner: null, reason: 'quiet' };
    return { cells, turn, last: move.path, taken: move.taken, quiet, seen, over };
  },
  outcome: (p) => p.over,
  readMove: (v) => (Array.isArray(v) && v.length >= 2 && v.length <= 20 && v.every((n) => Number.isInteger(n) && n >= 0 && n < 64) ? (v as number[]) : null),
};
