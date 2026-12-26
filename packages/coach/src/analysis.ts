import type { KataGoReply } from '@go-sensei/ai';
import { applyAction, newGame, parsePoint, whyIllegal, type Action, type Color, type GameConfig, type GameState, type Point } from '@go-sensei/rules';
import { factsOf, leftInAtari, type Fact } from './facts.ts';

export interface Candidate {
  move: Point | 'pass';
  /** Estimated points given up against the best move; 0 for the best one. */
  loss: number;
  facts: Fact[];
}

export interface Advice {
  /** Estimated final score from Black's side. An estimate from a short search, never an official score. */
  lead: number;
  /** Best first, at most three, all legal under our own rules. */
  candidates: Candidate[];
}

/** Turns a search result for exactly this position into advice. */
export function advise(state: GameState, reply: KataGoReply): Advice {
  const { size } = state.config;
  const sign = state.toPlay === 'B' ? 1 : -1;
  const options = (reply.moveInfos ?? []).flatMap((m) => {
    const move = m.move.toLowerCase() === 'pass' ? 'pass' as const : parsePoint(m.move, size);
    return move === null || (move !== 'pass' && whyIllegal(state, move.x, move.y)) ? [] : [{ ...m, move }];
  }).sort((a, b) => a.order - b.order);
  const best = options[0];
  if (!best) throw new Error('The engine returned no legal move');
  return {
    lead: best.scoreLead,
    // A move looked at only once or twice has no reliable estimate, so it is not offered as an alternative.
    candidates: options.filter((o, k) => k === 0 || o.visits >= Math.max(3, best.visits / 8)).slice(0, 3).map(({ move, scoreLead }) => ({
      move, loss: Math.max(0, (best.scoreLead - scoreLead) * sign), facts: move === 'pass' ? [] : factsOf(state, move),
    })),
  };
}

/** What a review stores for each position before a move, and for the final position. */
export interface PositionNote { lead: number; best: Point | 'pass' }

export interface Mistake {
  /** Index of the action, so the position before it is `actions.slice(0, index)`. */
  index: number;
  color: Color;
  played: Point | 'pass';
  best: Point | 'pass';
  loss: number;
  why: Fact[];
  /** What is wrong with the played move, as far as the rules engine can prove. */
  trouble: Fact[];
}

/** Below this a loss is within the noise of a short search. */
export const MISTAKE = 4;
export const MOST_MISTAKES = 6;

/** The positions to analyse: before every move, and the last one if play had not ended. */
export function positionsOf(config: GameConfig, actions: readonly Action[]): (GameState | null)[] {
  const out: (GameState | null)[] = [];
  let s = newGame(config);
  for (const a of actions) {
    out.push(s.phase === 'play' ? s : null);
    s = applyAction(s, a);
  }
  out.push(s.phase === 'play' ? s : null);
  return out;
}

/** The biggest estimated losses, largest first. A move is judged by the estimate just before and just after it. */
export function findMistakes(config: GameConfig, actions: readonly Action[], notes: readonly (PositionNote | null)[]): Mistake[] {
  const positions = positionsOf(config, actions);
  return actions.flatMap((a, index): Mistake[] => {
    const before = notes[index];
    const after = notes[index + 1];
    const state = positions[index];
    if (a.type === 'resume' || !before || !after || !state) return [];
    const played = a.type === 'pass' ? 'pass' as const : { x: a.x, y: a.y };
    const loss = (before.lead - after.lead) * (a.color === 'B' ? 1 : -1);
    const same = played === 'pass' ? before.best === 'pass' : before.best !== 'pass' && before.best.x === played.x && before.best.y === played.y;
    if (loss < MISTAKE || same) return [];
    const left = leftInAtari(applyAction(state, a));
    const own = a.type === 'pass' ? [] : factsOf(state, a).filter((f) => f.kind === 'self-atari');
    return [{ index, color: a.color, played, best: before.best, loss, why: before.best === 'pass' ? [] : factsOf(state, before.best), trouble: own.length > 0 ? own : left ? [left] : [] }];
  }).sort((a, b) => b.loss - a.loss).slice(0, MOST_MISTAKES);
}
