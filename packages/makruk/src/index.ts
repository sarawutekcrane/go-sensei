import { other, type BoardGame, type Outcome, type Side } from '@go-sensei/board';
import { BIA, Board, KHON, KHUN, MA, MET, RUEA, fromOf, kindOf, sideOf, toOf } from './pieces.ts';

export { BIA, KHON, KHUN, MA, MET, NGAI, RUEA, kindOf, sideOf } from './pieces.ts';

/** From and to, or one of the two calls about counting, which leave the turn where it is. */
export type Move = readonly number[];
export const COUNT: Move = [64];
export const STOP: Move = [65];

/**
 * The count that gives the weaker side a draw when it is not mated in time.
 * - board: no Bia is left; 64 moves; the weaker side starts it and may stop it.
 * - piece: one side has only its Khun; the limit follows the other side's strongest pieces. It runs by itself.
 */
export interface Count { kind: 'board' | 'piece'; by: Side; n: number; limit: number }

export interface Position {
  cells: readonly number[];
  turn: Side;
  last: readonly number[] | null;
  /** The side to move is in check. */
  check: boolean;
  count: Count | null;
  /** Pieces taken so far, in order. */
  taken: readonly number[];
  /** Positions since the last capture or move of a Bia. Older ones cannot come back. */
  seen: readonly string[];
  over: Outcome | null;
}

const BACK = [RUEA, MA, KHON, KHUN, MET, KHON, MA, RUEA]; // The Met stands on the right of its Khun, as each player sees it.
const START: Position = {
  cells: Array.from({ length: 64 }, (_, i) => {
    const y = i >> 3;
    return y === 0 ? BACK[7 - i]! + 8 : y === 2 ? BIA + 8 : y === 5 ? BIA : y === 7 ? BACK[i - 56]! : 0;
  }),
  turn: 0, last: null, check: false, count: null, taken: [], seen: [], over: null,
};

const VALUE = [0, 0, 1.5, 2.5, 3, 5, 1, 1.5];
/** Worth of a side's pieces; decides only who is the weaker side for the board count. */
export const strength = (cells: readonly number[], side: Side) => cells.reduce((sum, p) => sum + (sideOf(p) === side ? VALUE[kindOf(p)]! : 0), 0);
const number = (cells: readonly number[], side: Side) => cells.filter((p) => sideOf(p) === side).length;

/** The limit against a lone Khun, by the strongest kind the other side has. */
export function pieceLimit(cells: readonly number[], strong: Side): number {
  const have = (kind: number) => cells.filter((p) => p === kind + strong * 8).length;
  if (have(RUEA)) return have(RUEA) > 1 ? 8 : 16;
  if (have(KHON)) return have(KHON) > 1 ? 22 : 44;
  if (have(MA)) return have(MA) > 1 ? 32 : 64;
  return 64;
}

/** Whether the side to move may start the board count now. */
export const mayCount = (p: Position) => !p.over && p.count === null && !p.cells.some((c) => kindOf(c) === BIA) && strength(p.cells, p.turn) <= strength(p.cells, other(p.turn));
export const mayStop = (p: Position) => !p.over && p.count?.kind === 'board' && p.count.by === p.turn;

export const legalMoves = (p: Pick<Position, 'cells' | 'turn'>): [number, number][] => new Board(p.cells).legal(p.turn).map((m) => [fromOf(m), toOf(m)]);

/** Rules and their sources: docs/RULES.md. */
export const makruk: BoardGame<Position, Move> = {
  drawOffers: true,
  start: () => START,
  turn: (p) => p.turn,
  play(p, move) {
    if (p.over) return null;
    if (move.length === 1) {
      if (move[0] === COUNT[0]) return mayCount(p) ? { ...p, count: { kind: 'board', by: p.turn, n: 0, limit: 64 } } : null;
      return mayStop(p) ? { ...p, count: null } : null;
    }
    const board = new Board(p.cells);
    const m = board.legal(p.turn).find((x) => fromOf(x) === move[0] && toOf(x) === move[1]);
    if (m === undefined) return null;
    const gone = p.cells[toOf(m)]!;
    const settled = gone !== 0 || kindOf(p.cells[fromOf(m)]!) === BIA;
    board.do(m);
    const cells = Array.from(board.cells);
    const turn = other(p.turn);
    const key = `${turn}${cells.map((c) => c.toString(16)).join('')}`;
    const seen = settled ? [key] : [...p.seen, key];
    const check = board.inCheck(turn);

    let count = p.count && (p.count.by === p.turn ? { ...p.count, n: p.count.n + 1 } : p.count);
    const bare = ([0, 1] as const).find((s) => number(cells, s) === 1);
    // The board count gives way to the piece count, which goes on from the number of pieces on the board.
    if (count?.kind !== 'piece' && bare !== undefined && !cells.some((c) => kindOf(c) === BIA)) {
      count = { kind: 'piece', by: bare, n: cells.filter(Boolean).length, limit: pieceLimit(cells, other(bare)) };
    }

    let over: Outcome | null = null;
    if (board.legal(turn).length === 0) {
      if (!check) over = { winner: null, reason: 'stalemate' };
      // Whoever counts is asking for a draw, so a mate given while counting is no more than that.
      else if (count?.kind === 'board' && count.by === p.turn) over = { winner: null, reason: 'mate-counting' };
      else over = { winner: p.turn, reason: 'mate' };
    } else if (cells.filter(Boolean).length === 2) over = { winner: null, reason: 'bare' };
    else if (count && (count.n > count.limit || (count.n === count.limit && count.by === turn))) over = { winner: null, reason: 'counted' };
    else if (seen.filter((k) => k === key).length >= 3) over = { winner: null, reason: 'repetition' };
    return { cells, turn, last: [fromOf(m), toOf(m)], check, count, taken: gone ? [...p.taken, gone] : p.taken, seen, over };
  },
  outcome: (p) => p.over,
  readMove(v) {
    if (!Array.isArray(v) || !v.every(Number.isInteger)) return null;
    if (v.length === 1) return v[0] === COUNT[0] || v[0] === STOP[0] ? (v as number[]) : null;
    return v.length === 2 && v.every((n) => n >= 0 && n < 64) ? (v as number[]) : null;
  },
};
