import { handicapPoints } from './board.ts';
import { HANDICAP_KOMI, IllegalMoveError, RULE_PROFILES, replay } from './game.ts';
import type { Action, BoardSize, Color, GameConfig, Point, RuleSet } from './types.ts';

/** SGF letters do not skip "i", unlike human-readable labels. */
export const sgfPoint = (p: Point): string => String.fromCharCode(97 + p.x) + String.fromCharCode(97 + p.y);

const escapeText = (s: string): string => s.replace(/[\\\]]/g, '\\$&');

export interface SgfMeta { black?: string; white?: string; result?: string; date?: string }

export function toSgf(config: GameConfig, actions: readonly Action[], meta: SgfMeta = {}): string {
  const rules = config.rules === 'chinese' ? 'Chinese' : 'Japanese';
  let out = `(;GM[1]FF[4]CA[UTF-8]AP[GoSensei]SZ[${config.size}]RU[${rules}]KM[${config.komi}]`;
  if (config.handicap > 0) {
    out += `HA[${config.handicap}]AB${handicapPoints(config.size, config.handicap).map((p) => `[${sgfPoint(p)}]`).join('')}PL[W]`;
  }
  const { time } = config;
  if (time) out += `TM[${time.main}]${time.periods > 0 ? `OT[${time.periods}x${time.period} byo-yomi]` : ''}`;
  const fields = { PB: meta.black, PW: meta.white, DT: meta.date, RE: meta.result };
  for (const [k, v] of Object.entries(fields)) if (v) out += `${k}[${escapeText(v)}]`;
  for (const a of actions) {
    if (a.type === 'play') out += `;${a.color}[${sgfPoint(a)}]`;
    else if (a.type === 'pass') out += `;${a.color}[]`;
  }
  return `${out})`;
}

export type SgfProblem = 'not-sgf' | 'not-go' | 'size' | 'komi' | 'rules' | 'setup' | 'turn-order' | 'illegal-move' | 'too-large';

export class SgfError extends Error {
  readonly problem: SgfProblem;
  /** 1-based number of the move that failed, if any. */
  readonly move: number | null;
  constructor(problem: SgfProblem, move: number | null = null) {
    super(`SGF ${problem}${move === null ? '' : ` at move ${move}`}`);
    this.problem = problem;
    this.move = move;
  }
}

export interface SgfGame {
  config: GameConfig;
  actions: Action[];
  /** The file did not name its rules, so Japanese rules were assumed. */
  rulesAssumed: boolean;
  /** The file has variations; only the main line was read. */
  variationsSkipped: boolean;
}

const MAX_SGF = 1_000_000;

type Node = Map<string, string[]>;

/** Reads the first game's main line (the first branch at every fork). */
function mainLine(text: string): { nodes: Node[]; variations: boolean } {
  let i = text.indexOf('(;');
  if (i < 0) throw new SgfError('not-sgf');
  const nodes: Node[] = [];
  let node: Node | null = null;
  let depth = 0;
  let closed = false; // The main line ends at its first ")".
  let variations = false;
  for (; i < text.length; i++) {
    const c = text[i]!;
    if (c === '(') {
      depth++;
      if (closed) variations = true;
    } else if (c === ')') {
      closed = true;
      if (--depth === 0) return { nodes, variations };
    } else if (c === ';') {
      node = new Map();
      if (!closed) nodes.push(node);
    } else if (/[A-Za-z]/.test(c)) {
      const id = /^[A-Za-z]+/.exec(text.slice(i, i + 32))![0];
      i += id.length;
      const values: string[] = [];
      for (;;) {
        while (/\s/.test(text[i] ?? '')) i++;
        if (text[i] !== '[') break;
        let value = '';
        for (i++; text[i] !== ']'; i++) {
          if (i >= text.length) throw new SgfError('not-sgf');
          if (text[i] === '\\') i++;
          value += text[i] ?? '';
        }
        i++;
        values.push(value);
      }
      if (!node || values.length === 0) throw new SgfError('not-sgf');
      const key = id.replace(/[a-z]/g, ''); // Old files write long names such as "SiZe".
      node.set(key, [...(node.get(key) ?? []), ...values]);
      i--;
    } else if (!/\s/.test(c)) throw new SgfError('not-sgf');
  }
  throw new SgfError('not-sgf');
}

function readRules(value: string | undefined): RuleSet | null {
  if (!value?.trim()) return null;
  if (/^(chinese|cn)/i.test(value.trim())) return 'chinese';
  if (/^(japanese|jp)/i.test(value.trim())) return 'japanese';
  throw new SgfError('rules');
}

/** Imports a game record. Anything the app cannot represent exactly is refused, never guessed. */
export function fromSgf(text: string): SgfGame {
  if (text.length > MAX_SGF) throw new SgfError('too-large');
  const { nodes, variations } = mainLine(text);
  const root = nodes[0]!;
  const first = (key: string) => root.get(key)?.[0];
  if (Number(first('GM') ?? 1) !== 1) throw new SgfError('not-go');
  const size = Number(first('SZ') ?? 19);
  if (size !== 9 && size !== 13 && size !== 19) throw new SgfError('size');
  const rules = readRules(first('RU'));
  const handicap = Number(first('HA') ?? 0) || 0;

  const point = (value: string): Point | null => {
    if (value === '' || value === 'tt') return null;
    const p = { x: value.charCodeAt(0) - 97, y: value.charCodeAt(1) - 97 };
    if (value.length !== 2 || p.x < 0 || p.y < 0 || p.x >= size || p.y >= size) throw new SgfError('not-sgf');
    return p;
  };

  // The only set-up supported is standard handicap placement in the first node.
  if (nodes.some((n, k) => n.has('AW') || n.has('AE') || (k > 0 && n.has('AB')))) throw new SgfError('setup');
  const placed = (root.get('AB') ?? []).map((v) => (/^[a-s]{2}$/.test(v) ? v : 'x')).sort();
  let expected: string[] = [];
  try {
    expected = handicap >= 2 ? handicapPoints(size as BoardSize, handicap).map(sgfPoint).sort() : [];
  } catch {
    throw new SgfError('setup');
  }
  if (placed.join() !== expected.join()) throw new SgfError('setup');

  const stones = expected.length;
  const fallback = stones > 0 ? HANDICAP_KOMI : RULE_PROFILES[rules ?? 'japanese'].defaultKomi;
  const komi = first('KM')?.trim() ? Number(first('KM')) : fallback;
  if (!Number.isInteger(komi * 2) || Math.abs(komi) > 100) throw new SgfError('komi');

  const config: GameConfig = { size, rules: rules ?? 'japanese', komi, handicap: stones };
  const actions: Action[] = [];
  let turn: Color = stones > 0 ? 'W' : 'B';
  let passes = 0;
  for (const n of nodes) {
    for (const color of ['B', 'W'] as const) {
      const value = n.get(color)?.[0];
      if (value === undefined) continue;
      if (passes === 2) {
        actions.push({ type: 'resume' });
        passes = 0;
      }
      const number = actions.filter((a) => a.type !== 'resume').length + 1;
      if (color !== turn) throw new SgfError('turn-order', number);
      const p = point(value);
      actions.push(p ? { type: 'play', color, ...p } : { type: 'pass', color });
      passes = p ? 0 : passes + 1;
      turn = color === 'B' ? 'W' : 'B';
    }
  }
  try {
    replay(config, actions);
  } catch (e) {
    if (!(e instanceof IllegalMoveError)) throw e;
    let good = 0;
    while (good < actions.length) {
      try {
        replay(config, actions.slice(0, good + 1));
      } catch {
        break;
      }
      good++;
    }
    throw new SgfError('illegal-move', actions.slice(0, good + 1).filter((a) => a.type !== 'resume').length);
  }
  return { config, actions, rulesAssumed: rules === null, variationsSkipped: variations };
}
