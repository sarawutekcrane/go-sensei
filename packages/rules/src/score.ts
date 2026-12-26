import { chainAt, colorOf, neighbors, opponent } from './board.ts';
import { RULE_PROFILES } from './game.ts';
import { EMPTY, type Color, type GameState } from './types.ts';

export interface Marks {
  /** Any stone of a chain agreed dead marks the whole chain. */
  dead: readonly number[];
  /** Japanese rules only: chains agreed to be in seki. Eyes they surround are not territory. */
  seki: readonly number[];
}
export const NO_MARKS: Marks = { dead: [], seki: [] };

export interface SideScore {
  /** Living stones; part of the total only under area scoring. */
  stones: number;
  territory: number;
  /** Captured during play plus agreed dead; part of the total only under territory scoring. */
  prisoners: number;
  komi: number;
  handicapBonus: number;
  total: number;
}

export interface ScoreResult {
  method: 'area' | 'territory';
  black: SideScore;
  white: SideScore;
  winner: Color | null;
  margin: number;
  /** Who is credited with each point, or null for neutral points. */
  owner: (Color | null)[];
  /** Empty points credited to nobody. Before a Japanese count these should be ordinary dame or seki. */
  neutral: number[];
}

export function expandChains(state: GameState, points: readonly number[]): Set<number> {
  const out = new Set<number>();
  for (const p of points) {
    if (state.board[p] === EMPTY || out.has(p)) continue;
    for (const s of chainAt(state.board, p, state.config.size).stones) out.add(s);
  }
  return out;
}

export function score(state: GameState, marks: Marks = NO_MARKS): ScoreResult {
  const { size, rules, komi, handicap } = state.config;
  const method = RULE_PROFILES[rules].scoring;
  const dead = expandChains(state, marks.dead);
  const seki = method === 'territory' ? expandChains(state, marks.seki) : new Set<number>();
  const deadCount = { B: 0, W: 0 };
  const board = state.board.slice();
  for (const i of dead) {
    deadCount[colorOf(board[i]!)!]++;
    board[i] = EMPTY;
  }

  const owner: (Color | null)[] = new Array(board.length).fill(null);
  const neutral: number[] = [];
  const stones = { B: 0, W: 0 };
  const territory = { B: 0, W: 0 };
  const seen = new Set<number>();
  for (let i = 0; i < board.length; i++) {
    const c = colorOf(board[i]!);
    if (c) {
      stones[c]++;
      owner[i] = c;
      continue;
    }
    if (seen.has(i)) continue;
    seen.add(i);
    const region = [i];
    const borders = new Set<Color>();
    let touchesSeki = false;
    for (let k = 0; k < region.length; k++) {
      for (const n of neighbors(region[k]!, size)) {
        const nc = colorOf(board[n]!);
        if (nc) {
          borders.add(nc);
          if (seki.has(n)) touchesSeki = true;
        } else if (!seen.has(n)) {
          seen.add(n);
          region.push(n);
        }
      }
    }
    const only = borders.size === 1 ? [...borders][0]! : null;
    if (only && !touchesSeki) {
      territory[only] += region.length;
      for (const p of region) owner[p] = only;
    } else neutral.push(...region);
  }

  const side = (c: Color): SideScore => {
    const prisoners = state.captures[c] + deadCount[opponent(c)];
    const komiPart = c === 'W' ? komi : 0;
    const handicapBonus = c === 'W' && method === 'area' ? handicap : 0;
    const base = method === 'area' ? stones[c] + territory[c] : territory[c] + prisoners;
    return { stones: stones[c], territory: territory[c], prisoners, komi: komiPart, handicapBonus, total: base + komiPart + handicapBonus };
  };
  const black = side('B');
  const white = side('W');
  const diff = black.total - white.total;
  return { method, black, white, winner: diff > 0 ? 'B' : diff < 0 ? 'W' : null, margin: Math.abs(diff), owner, neutral };
}
