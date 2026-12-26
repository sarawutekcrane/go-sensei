import { chainAt, neighbors, play, whyIllegal, type GameState, type Point } from '@go-sensei/rules';

/**
 * Things the rules engine can prove about a move. The coach explains moves only with these and with the
 * engine's own numbers, so it never invents a strategic reason.
 */
export type Fact =
  | { kind: 'capture' | 'escape' | 'atari' | 'self-atari' | 'left-atari'; stones: number }
  | { kind: 'connect' | 'cut'; groups: number }
  | { kind: 'corner' | 'side' | 'centre' };

/** Chains next to a point, each counted once. */
function chainsAround(state: GameState, i: number, color: number) {
  const { size } = state.config;
  const seen = new Set<number>();
  return neighbors(i, size).flatMap((n) => {
    if (state.board[n] !== color || seen.has(n)) return [];
    const chain = chainAt(state.board, n, size);
    chain.stones.forEach((s) => seen.add(s));
    return [chain];
  });
}

const count = (chains: { stones: number[] }[]) => chains.reduce((n, c) => n + c.stones.length, 0);

/** Facts about playing a legal move at `p` for the side to move, most urgent first. */
export function factsOf(state: GameState, p: Point): Fact[] {
  const { size } = state.config;
  const i = p.y * size + p.x;
  const [own, enemy] = state.toPlay === 'B' ? [1, 2] : [2, 1];
  const next = play(state, p.x, p.y);
  const out: Fact[] = [];
  const mine = chainsAround(state, i, own);
  const theirs = chainsAround(state, i, enemy);
  const group = chainAt(next.board, i, size);

  const captured = theirs.filter((c) => c.liberties.size === 1);
  if (captured.length > 0) out.push({ kind: 'capture', stones: count(captured) });
  const rescued = mine.filter((c) => c.liberties.size === 1);
  if (rescued.length > 0 && group.liberties.size > 1) out.push({ kind: 'escape', stones: count(rescued) });
  const threatened = chainsAround(next, i, enemy).filter((c) => c.liberties.size === 1);
  if (threatened.length > 0) out.push({ kind: 'atari', stones: count(threatened) });
  if (group.liberties.size === 1 && captured.length === 0) out.push({ kind: 'self-atari', stones: group.stones.length });
  if (mine.length > 1) out.push({ kind: 'connect', groups: mine.length });
  if (theirs.length - captured.length > 1) out.push({ kind: 'cut', groups: theirs.length - captured.length });

  // Early on, where a move stands is a fact too: corners need the fewest stones to surround territory.
  if (out.length === 0 && state.board.reduce((n, c) => n + (c ? 1 : 0), 0) < size) {
    const edge = (v: number) => Math.min(v, size - 1 - v) < size / 3;
    const near = Number(edge(p.x)) + Number(edge(p.y));
    out.push({ kind: near === 2 ? 'corner' : near === 1 ? 'side' : 'centre' });
  }
  return out;
}

/** After a move (or pass), stones of the side that moved which the opponent can take at once. */
export function leftInAtari(after: GameState): Fact | null {
  const { size } = after.config;
  const mover = after.toPlay === 'B' ? 2 : 1;
  const seen = new Set<number>();
  let stones = 0;
  after.board.forEach((c, i) => {
    if (c !== mover || seen.has(i)) return;
    const chain = chainAt(after.board, i, size);
    chain.stones.forEach((s) => seen.add(s));
    const [last] = chain.liberties;
    if (chain.liberties.size === 1 && whyIllegal(after, last! % size, Math.floor(last! / size)) === null) stones += chain.stones.length;
  });
  return stones > 0 ? { kind: 'left-atari', stones } : null;
}

export type Area = 'top-left' | 'top' | 'top-right' | 'left' | 'middle' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';
const ROWS: Area[][] = [['top-left', 'top', 'top-right'], ['left', 'middle', 'right'], ['bottom-left', 'bottom', 'bottom-right']];

/** The part of the board a point is in, for a hint that does not give the move away. */
export const areaOf = (p: Point, size: number): Area => ROWS[Math.floor((p.y * 3) / size)]![Math.floor((p.x * 3) / size)]!;
