import { other, type BoardGame, type Outcome, type Side } from '@go-sensei/board';
import { ALL_CASTLES, BISHOP, KING, KNIGHT, PAWN, PROMOTIONS, QUEEN, apply, fromFen, inCheck, kindOf, legal, nameToSquare, sideOf, squareName, type Placement } from './pieces.ts';

export { BISHOP, KING, KNIGHT, PAWN, PROMOTIONS, QUEEN, ROOK, kindOf, sideOf, squareName } from './pieces.ts';

/** From, to, and the kind a pawn becomes; or the claim of a draw, which ends the game. */
export type Move = readonly number[];
export const CLAIM: Move = [64];

export interface Position extends Placement {
  last: readonly number[] | null;
  /** The side to move is in check. */
  check: boolean;
  /** Pieces taken so far, in order. */
  taken: readonly number[];
  /** Moves in a row, by both sides together, without a capture or a pawn move. */
  quiet: number;
  /** Positions since then. Older ones cannot come back. */
  seen: readonly string[];
  over: Outcome | null;
}

const START: Position = {
  ...fromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), castles: ALL_CASTLES,
  last: null, check: false, taken: [], quiet: 0, seen: [], over: null,
};
const textOf = (p: Placement) => `${p.turn}${p.castles.toString(16)}${p.passed ?? ''}/${p.cells.map((c) => c.toString(16)).join('')}`;
const START_TEXT = textOf(START);
const times = (p: Position) => {
  const now = p.seen.at(-1) ?? START_TEXT;
  return p.seen.filter((s) => s === now).length;
};

/** Why the side to move may claim a draw now, or null. */
export function claim(p: Position): 'claim-repetition' | 'claim-fifty' | null {
  if (p.over) return null;
  return times(p) >= 3 ? 'claim-repetition' : p.quiet >= 100 ? 'claim-fifty' : null;
}
export const legalMoves = (p: Placement): number[][] => legal(p).map((m) => (m.promote ? [m.from, m.to, m.promote] : [m.from, m.to]));
/** A move as engines write it, such as e2e4 or e7e8q. */
export const toUci = (m: Move) => squareName(m[0]!) + squareName(m[1]!) + (m[2] ? ' kqbnr'[m[2]] : '');
export const fromUci = (text: string): Move => [nameToSquare(text), nameToSquare(text.slice(2)), ...(text[4] ? [' kqbnr'.indexOf(text[4])] : [])];

const shade = (s: number) => ((s >> 3) + s) & 1;
/** Pieces other than kings, with the shade of a bishop's square. */
const pieces = (cells: readonly number[], side: Side) => cells.flatMap((c, i) => (sideOf(c) === side && kindOf(c) !== KING ? [{ kind: kindOf(c), shade: shade(i) }] : []));

/** Whether a side could still give mate if the other helped. Used when time runs out. */
export function canMate(cells: readonly number[], side: Side): boolean {
  const own = pieces(cells, side);
  const rival = pieces(cells, other(side));
  if (own.length === 0) return false;
  if (own.length === 1 && own[0]!.kind === KNIGHT) return rival.some((p) => p.kind !== QUEEN);
  if (own.every((p) => p.kind === BISHOP && p.shade === own[0]!.shade)) return rival.some((p) => p.kind === PAWN || p.kind === KNIGHT || (p.kind === BISHOP && p.shade !== own[0]!.shade));
  return true;
}

/** Rules and their sources: docs/RULES.md. */
export const chess: BoardGame<Position, Move> = {
  drawOffers: true,
  start: () => START,
  turn: (p) => p.turn,
  play(p, move) {
    if (p.over) return null;
    if (move.length === 1) {
      const reason = claim(p);
      return reason && { ...p, over: { winner: null, reason } };
    }
    const m = legal(p).find((x) => x.from === move[0] && x.to === move[1] && x.promote === (move[2] ?? 0));
    if (!m) return null;
    const { taken: gone, ...after } = apply(p, m);
    const answers = legal(after);
    // A passed square matters only if a pawn can really be taken there, also when positions are compared.
    if (after.passed !== null && !answers.some((x) => x.to === after.passed && kindOf(after.cells[x.from]!) === PAWN)) after.passed = null;
    const settled = gone !== 0 || kindOf(p.cells[m.from]!) === PAWN;
    const check = inCheck(after.cells, after.turn);
    const next: Position = {
      ...after, last: [m.from, m.to], check, taken: gone ? [...p.taken, gone] : p.taken, quiet: settled ? 0 : p.quiet + 1,
      seen: [...(settled ? [] : p.seen.length > 0 ? p.seen : [textOf(p)]), textOf(after)], over: null,
    };
    let over: Outcome | null = null;
    if (answers.length === 0) over = check ? { winner: p.turn, reason: 'mate' } : { winner: null, reason: 'stalemate' };
    else if (!canMate(next.cells, 0) && !canMate(next.cells, 1)) over = { winner: null, reason: 'dead' };
    else if (times(next) >= 5) over = { winner: null, reason: 'fivefold' };
    else if (next.quiet >= 150) over = { winner: null, reason: 'seventy-five' };
    return { ...next, over };
  },
  outcome: (p) => p.over,
  canWin: (p, side) => canMate(p.cells, side),
  readMove(v) {
    if (!Array.isArray(v) || !v.every(Number.isInteger)) return null;
    if (v.length === 1) return v[0] === CLAIM[0] ? (v as number[]) : null;
    if (v.length === 3 && !PROMOTIONS.includes(v[2])) return null;
    return (v.length === 2 || v.length === 3) && v[0] >= 0 && v[0] < 64 && v[1] >= 0 && v[1] < 64 ? (v as number[]) : null;
  },
};
