import { cellOf, chainAt, handicapPoints, neighbors, opponent, positionKey } from './board.ts';
import { EMPTY, type Action, type Color, type GameConfig, type GameState, type IllegalReason, type RuleSet } from './types.ts';

export interface RuleProfile {
  scoring: 'area' | 'territory';
  repetition: 'positional-superko' | 'simple-ko';
  defaultKomi: number;
}

/** See docs/RULES.md for the interpretation behind each profile. */
export const RULE_PROFILES: Record<RuleSet, RuleProfile> = {
  chinese: { scoring: 'area', repetition: 'positional-superko', defaultKomi: 7.5 },
  japanese: { scoring: 'territory', repetition: 'simple-ko', defaultKomi: 6.5 },
};

export const HANDICAP_KOMI = 0.5;

export function newGame(config: GameConfig): GameState {
  if (![9, 13, 19].includes(config.size)) throw new RangeError(`Unsupported board size ${config.size}`);
  if (!(config.rules in RULE_PROFILES)) throw new RangeError(`Unsupported rules ${config.rules}`);
  if (!Number.isFinite(config.komi) || !Number.isInteger(config.komi * 2) || Math.abs(config.komi) > 100) {
    throw new RangeError(`Komi must be a multiple of 0.5 within ±100, got ${config.komi}`);
  }
  const board = new Uint8Array(config.size * config.size);
  for (const p of handicapPoints(config.size, config.handicap)) board[p.y * config.size + p.x] = cellOf('B');
  const toPlay = config.handicap > 0 ? 'W' : 'B';
  const key = positionKey(board);
  return {
    config: { ...config }, board, toPlay, phase: 'play', actions: [], captures: { B: 0, W: 0 }, lastMove: null,
    koPoint: null, passes: 0, positions: new Set([key]), situations: new Set([key + toPlay]), repetition: false,
  };
}

/** Starts from an arbitrary position, for lessons and tests. Rows run top to bottom: X black, O white, . empty. */
export function fromDiagram(rows: readonly string[], config: GameConfig, toPlay: Color = 'B'): GameState {
  const base = newGame(config);
  const { size } = config;
  const board = base.board.slice();
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (x >= size || y >= size || !'XO.'.includes(ch)) throw new RangeError(`Bad diagram row ${y}: ${row}`);
    if (ch !== '.') board[y * size + x] = cellOf(ch === 'X' ? 'B' : 'W');
  }));
  board.forEach((c, i) => {
    if (c !== EMPTY && chainAt(board, i, size).liberties.size === 0) throw new RangeError(`Stone without liberties at index ${i}`);
  });
  const key = positionKey(board);
  return { ...base, board, toPlay, positions: new Set([key]), situations: new Set([key + toPlay]) };
}

interface Placement { board: Uint8Array; captured: number[]; koPoint: number | null }

function place(state: GameState, x: number, y: number): Placement | IllegalReason {
  const { size, rules } = state.config;
  if (state.phase !== 'play') return 'not-playing';
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= size || y >= size) return 'off-board';
  const i = y * size + x;
  if (state.board[i] !== EMPTY) return 'occupied';
  if (state.koPoint === i) return 'ko';

  const board = state.board.slice();
  const enemy = cellOf(opponent(state.toPlay));
  board[i] = cellOf(state.toPlay);
  const captured: number[] = [];
  for (const n of neighbors(i, size)) {
    if (board[n] !== enemy) continue;
    const chain = chainAt(board, n, size);
    if (chain.liberties.size > 0) continue;
    for (const s of chain.stones) board[s] = EMPTY;
    captured.push(...chain.stones);
  }
  const own = chainAt(board, i, size);
  if (own.liberties.size === 0) return 'suicide';

  const isKo = captured.length === 1 && own.stones.length === 1 && own.liberties.size === 1;
  if (RULE_PROFILES[rules].repetition === 'positional-superko') {
    if (state.positions.has(positionKey(board))) return isBasicKo(state, i) ? 'ko' : 'superko';
    return { board, captured, koPoint: null };
  }
  return { board, captured, koPoint: isKo ? captured[0]! : null };
}

/** Distinguishes the familiar immediate recapture from a longer cycle, for clearer messages. */
function isBasicKo(state: GameState, i: number): boolean {
  const last = state.lastMove;
  if (!last) return false;
  const { size } = state.config;
  const chain = chainAt(state.board, last.y * size + last.x, size);
  return chain.stones.length === 1 && chain.liberties.size === 1 && chain.liberties.has(i);
}

export function whyIllegal(state: GameState, x: number, y: number): IllegalReason | null {
  const r = place(state, x, y);
  return typeof r === 'string' ? r : null;
}

export function legalMoves(state: GameState): number[] {
  const { size } = state.config;
  const out: number[] = [];
  for (let i = 0; i < state.board.length; i++) {
    if (whyIllegal(state, i % size, Math.floor(i / size)) === null) out.push(i);
  }
  return out;
}

export class IllegalMoveError extends Error {
  readonly reason: IllegalReason;
  constructor(reason: IllegalReason) {
    super(`Illegal move: ${reason}`);
    this.reason = reason;
  }
}

export function applyAction(state: GameState, action: Action): GameState {
  const actions = [...state.actions, action];
  if (action.type === 'resume') {
    if (state.phase !== 'scoring') throw new IllegalMoveError('not-playing');
    return { ...state, actions, phase: 'play', passes: 0 };
  }
  if (state.phase !== 'play') throw new IllegalMoveError('not-playing');
  if (action.color !== state.toPlay) throw new IllegalMoveError('wrong-turn');
  const next = opponent(state.toPlay);

  if (action.type === 'pass') {
    const passes = state.passes + 1;
    // A pass lifts the simple-ko ban but never counts as a repeated position.
    return { ...state, actions, toPlay: next, passes, phase: passes >= 2 ? 'scoring' : 'play', koPoint: null, lastMove: null, repetition: false };
  }

  const placed = place(state, action.x, action.y);
  if (typeof placed === 'string') throw new IllegalMoveError(placed);
  const key = positionKey(placed.board);
  const situation = key + next;
  const captures = { ...state.captures };
  captures[action.color] += placed.captured.length;
  return {
    config: state.config, board: placed.board, toPlay: next, phase: 'play', actions, captures,
    lastMove: { x: action.x, y: action.y }, koPoint: placed.koPoint, passes: 0,
    positions: new Set(state.positions).add(key), situations: new Set(state.situations).add(situation),
    repetition: state.situations.has(situation),
  };
}

export const play = (s: GameState, x: number, y: number): GameState => applyAction(s, { type: 'play', color: s.toPlay, x, y });
export const pass = (s: GameState): GameState => applyAction(s, { type: 'pass', color: s.toPlay });
export const resume = (s: GameState): GameState => applyAction(s, { type: 'resume' });

/** Rebuilds a game from its record; throws IllegalMoveError if the record is not legal. */
export const replay = (config: GameConfig, actions: readonly Action[]): GameState => actions.reduce(applyAction, newGame(config));

export const undo = (s: GameState): GameState => replay(s.config, s.actions.slice(0, -1));
