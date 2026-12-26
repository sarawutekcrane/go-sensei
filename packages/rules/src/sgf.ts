import { handicapPoints } from './board.ts';
import type { Action, GameConfig, Point } from './types.ts';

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
  const fields = { PB: meta.black, PW: meta.white, DT: meta.date, RE: meta.result };
  for (const [k, v] of Object.entries(fields)) if (v) out += `${k}[${escapeText(v)}]`;
  for (const a of actions) {
    if (a.type === 'play') out += `;${a.color}[${sgfPoint(a)}]`;
    else if (a.type === 'pass') out += `;${a.color}[]`;
  }
  return `${out})`;
}
