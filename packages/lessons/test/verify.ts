import { chainAt, colorOf, fromDiagram, legalMoves, neighbors, opponent, parsePoint, pass, play, pointLabel, positionKey, type Color, type GameState } from '@go-sensei/rules';
import type { Goal, Step } from '../src/index.ts';

export const start = (step: Pick<Step, 'rows'>): GameState => fromDiagram(step.rows, { size: 9, rules: 'chinese', komi: 0, handicap: 0 });
export const index = (label: string): number => {
  const p = parsePoint(label, 9);
  if (!p) throw new Error(`Bad label ${label}`);
  return p.y * 9 + p.x;
};
const at = (g: GameState, i: number) => play(g, i % 9, Math.floor(i / 9));

/** Points that can matter in a local fight: near the target, its liberties, or capturing its attackers. */
function candidates(g: GameState, target: number): number[] {
  const { stones, liberties } = chainAt(g.board, target, 9);
  const near = new Set(liberties);
  for (const l of liberties) for (const n of neighbors(l, 9)) if (g.board[n] === 0) near.add(n);
  for (const s of stones) {
    for (const n of neighbors(s, 9)) {
      if (g.board[n] === 0 || g.board[n] === g.board[target]) continue;
      const enemy = chainAt(g.board, n, 9).liberties;
      if (enemy.size <= 2) enemy.forEach((l) => near.add(l));
    }
  }
  const legal = new Set(legalMoves(g));
  return [...near].filter((i) => legal.has(i));
}

/** Can the side to move capture the chain at target within this many of its own moves, against any defence? */
export function canCapture(g: GameState, target: number, moves: number, memo = new Map<string, boolean>()): boolean {
  // Each liberty costs the attacker a move, so a chain with more liberties than moves left is out of reach.
  if (chainAt(g.board, target, 9).liberties.size > moves) return false;
  const key = `${positionKey(g.board)}${g.lastMove?.x},${g.lastMove?.y},${moves}`; // The last move matters for ko.
  const known = memo.get(key);
  if (known !== undefined) return known;
  const result = search(g, target, moves, memo);
  memo.set(key, result);
  return result;
}

function search(g: GameState, target: number, moves: number, memo: Map<string, boolean>): boolean {
  const owner = colorOf(g.board[target]!);
  return candidates(g, target).some((i) => {
    const next = at(g, i);
    if (colorOf(next.board[target]!) !== owner) return true;
    const replies = [pass(next), ...candidates(next, target).map((r) => at(next, r))];
    return replies.every((r) => canCapture({ ...r, phase: 'play', passes: 0 }, target, moves - 1, memo));
  });
}

const DEPTH = 6;

export function achieves(before: GameState, i: number, goal: Goal): boolean {
  const g = at(before, i);
  const me: Color = before.toPlay;
  switch (goal.kind) {
    case 'point': return true;
    case 'capture': return g.captures[me] >= goal.stones;
    case 'liberties': return chainAt(g.board, index(goal.target), 9).liberties.size >= goal.atLeast;
    case 'connect': return chainAt(g.board, index(goal.a), 9).stones.includes(index(goal.b));
    case 'double-atari': {
      const chains = new Set<number>();
      g.board.forEach((c, k) => {
        if (colorOf(c) !== opponent(me)) return;
        const chain = chainAt(g.board, k, 9);
        if (chain.liberties.size === 1) chains.add(Math.min(...chain.stones));
      });
      const replies = legalMoves(g).map((r) => at(g, r));
      return chains.size >= 2 && replies.every((r) => legalMoves(r).some((k) => at(r, k).captures[me] > r.captures[me]));
    }
    case 'kill': {
      const target = index(goal.target);
      const memo = new Map<string, boolean>();
      if (colorOf(g.board[target]!) !== opponent(me)) return true;
      return [pass(g), ...candidates(g, target).map((r) => at(g, r))].every((r) => canCapture(r, target, (goal.within ?? DEPTH) - 1, memo));
    }
    case 'live': return !canCapture(g, index(goal.target), DEPTH);
  }
}

/** Every move that reaches the goal. Life-and-death goals only consider moves near the group. */
export const solve = (g: GameState, goal: Goal): string[] =>
  (goal.kind === 'kill' || goal.kind === 'live' ? candidates(g, index(goal.target)) : legalMoves(g)).filter((i) => achieves(g, i, goal)).map((i) => pointLabel({ x: i % 9, y: Math.floor(i / 9) }, 9)).sort();
