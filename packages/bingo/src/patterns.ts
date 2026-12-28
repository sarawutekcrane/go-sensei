/** A set of squares of one card: bit `5 * row + column` for each. */
export type Mask = number;
export const CENTER = 12;
export const FULL: Mask = 0x1ffffff;

export const PATTERNS = ['line', 'two-lines', 'corners', 'x', 'plus', 'full'] as const;
export type Pattern = (typeof PATTERNS)[number];
export type Combine = 'any' | 'all' | 'stages';

const mask = (inside: (row: number, column: number) => boolean): Mask => {
  let m = 0;
  for (let i = 0; i < 25; i++) if (inside(Math.floor(i / 5), i % 5)) m |= 1 << i;
  return m;
};
const FIVE = [0, 1, 2, 3, 4];
/** Five rows, five columns and the two long diagonals. */
export const LINES: readonly Mask[] = [...FIVE.map((n) => mask((r) => r === n)), ...FIVE.map((n) => mask((_, c) => c === n)), mask((r, c) => r === c), mask((r, c) => r + c === 4)];

/** Every way to complete each pattern. */
export const WAYS: Record<Pattern, readonly Mask[]> = {
  line: LINES,
  'two-lines': LINES.flatMap((a, i) => LINES.slice(i + 1).map((b) => a | b)),
  corners: [mask((r, c) => r % 4 === 0 && c % 4 === 0)],
  x: [LINES[10]! | LINES[11]!],
  plus: [LINES[2]! | LINES[7]!],
  full: [FULL],
};

/** Every way to meet the target: one pattern of several, or all of them on the same card. Shared squares count once. */
function waysOf(patterns: readonly Pattern[], all: boolean): readonly Mask[] {
  if (!all) return patterns.flatMap((p) => WAYS[p]);
  return patterns.reduce<readonly Mask[]>((sets, p) => [...new Set(sets.flatMap((s) => WAYS[p].map((w) => s | w)))], [0]);
}
const known = new Map<string, readonly Mask[]>();
export function ways(patterns: readonly Pattern[], all: boolean): readonly Mask[] {
  const key = `${all} ${patterns.join()}`;
  let list = known.get(key);
  if (!list) known.set(key, list = waysOf(patterns, all));
  return list;
}

const has = (covered: Mask, way: Mask) => (way & ~covered) === 0;
/** The first completed way, or null. */
export const completed = (covered: Mask, list: readonly Mask[]): Mask | null => list.find((w) => has(covered, w)) ?? null;
export const meets = (covered: Mask, pattern: Pattern) => WAYS[pattern].some((w) => has(covered, w));

function count(m: Mask) {
  let n = 0;
  for (let rest = m; rest; rest &= rest - 1) n++;
  return n;
}
/** The fewest squares still needed. */
export const missing = (covered: Mask, list: readonly Mask[]) => Math.min(...list.map((w) => count(w & ~covered)));
