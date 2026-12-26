import { chainAt, colorOf, legalMoves, neighbors, parsePoint, replay, whyIllegal, type Action, type GameConfig, type GameState, type Point } from '@go-sensei/rules';
import type { LevelPlan } from './levels.ts';

/** Query and reply formats of the engine's kg_query function (a subset of KataGo's analysis protocol). */
export interface KataGoQuery {
  size: number;
  komi: number;
  rules: string;
  initialStones: [string, number, number][];
  initialPlayer: 'B' | 'W';
  moves: [string, number, number][];
  visits: number;
  maxTime?: number;
  wideRootNoise?: number;
  rootPolicyTemperature?: number;
  ownership?: boolean;
}
export interface KataGoReply {
  error?: string;
  visits?: number;
  /** Winrate and score are from Black's side. */
  moveInfos?: { move: string; visits: number; order: number; scoreLead: number }[];
  /** Row-major from the top; +1 = Black. */
  ownership?: number[];
}

/** Our Chinese profile exactly. The handicap bonus is folded into komi so resumed games keep it too. */
const RULES = { chinese: 'koPOSITIONALscoreAREAtaxNONEsui0whb0', japanese: 'japanese' } as const;

/**
 * KataGo treats two passes as the end of the game, so after "resume" the position is sent as a fresh
 * set-up with the prisoners converted to komi, which is equivalent for scoring.
 */
export function positionQuery(config: GameConfig, actions: readonly Action[]): Omit<KataGoQuery, 'visits'> {
  const { size, rules } = config;
  const from = actions.reduce((at, a, i) => (a.type === 'resume' ? i + 1 : at), 0);
  const start = replay(config, actions.slice(0, from));
  const komi = config.komi + (rules === 'chinese' ? config.handicap : start.captures.W - start.captures.B);
  const initialStones: KataGoQuery['initialStones'] = [];
  start.board.forEach((c, i) => {
    const color = colorOf(c);
    if (color) initialStones.push([color, i % size, Math.floor(i / size)]);
  });
  const moves = actions.slice(from).map((a): [string, number, number] => {
    if (a.type === 'resume') throw new Error('unreachable');
    return a.type === 'pass' ? [a.color, -1, -1] : [a.color, a.x, a.y];
  });
  return { size, komi, rules: RULES[rules], initialStones, initialPlayer: start.toPlay, moves };
}

/** Never fill a simple one-point eye: no level should destroy its own living group by accident. */
function fillsOwnEye(state: GameState, i: number): boolean {
  const own = state.toPlay === 'B' ? 1 : 2;
  return neighbors(i, state.config.size).every((n) => state.board[n] === own && chainAt(state.board, n, state.config.size).liberties.size > 1);
}

function instinctiveMove(state: GameState, random: () => number): Point | null {
  const { size } = state.config;
  const last = state.lastMove;
  if (!last) return null;
  const near = legalMoves(state).filter((i) => Math.abs((i % size) - last.x) + Math.abs(Math.floor(i / size) - last.y) <= 2 && !fillsOwnEye(state, i));
  const i = near[Math.floor(random() * near.length)];
  return i === undefined ? null : { x: i % size, y: Math.floor(i / size) };
}

/** Turns search results into a move for the level. Every result is checked against our own rules engine. */
export function selectMove(state: GameState, reply: KataGoReply, plan: LevelPlan, random: () => number = Math.random): Point | 'pass' {
  const { size } = state.config;
  const sign = state.toPlay === 'B' ? 1 : -1;
  const options = (reply.moveInfos ?? []).flatMap((m) => {
    const move = m.move.toLowerCase() === 'pass' ? 'pass' as const : parsePoint(m.move, size);
    if (move === null || (move !== 'pass' && whyIllegal(state, move.x, move.y))) return [];
    return [{ move, order: m.order, lead: m.scoreLead * sign }];
  }).sort((a, b) => a.order - b.order);
  const best = options[0];
  if (!best) throw new Error('The engine returned no legal move');
  if (best.move === 'pass') return 'pass';
  if (plan.slip > 0 && random() < plan.slip) {
    const slip = instinctiveMove(state, random);
    if (slip) return slip;
  }
  if (plan.scoreBlur === 0) return best.move;
  const stones = options.filter((o) => o.move !== 'pass');
  const top = Math.max(...stones.map((o) => o.lead));
  const weights = stones.map((o) => Math.exp((o.lead - top) / plan.scoreBlur));
  let r = random() * weights.reduce((a, b) => a + b, 0);
  for (let k = 0; k < stones.length; k++) {
    r -= weights[k]!;
    if (r <= 0) return stones[k]!.move;
  }
  return best.move;
}

/** Chains whose points the engine expects the opponent to own. */
export function deadFromOwnership(state: GameState, ownership: readonly number[]): number[] {
  const { size } = state.config;
  const seen = new Set<number>();
  const dead: number[] = [];
  state.board.forEach((c, i) => {
    if (c === 0 || seen.has(i)) return;
    const { stones } = chainAt(state.board, i, size);
    stones.forEach((s) => seen.add(s));
    const mean = stones.reduce((sum, s) => sum + ownership[s]!, 0) / stones.length;
    if ((c === 1 ? mean : -mean) < -0.5) dead.push(...stones);
  });
  return dead;
}
