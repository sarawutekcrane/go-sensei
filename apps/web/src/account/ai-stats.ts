import type { GameId } from '../games.ts';
import { MEMBERS, ONLINE_URL } from '../env.ts';
import { api } from './api.ts';
import { memberToken } from './auth.ts';

export interface Totals { wins: number; losses: number; draws: number }
interface Kept { device: string; games: Partial<Record<GameId, Totals>>; /** Games whose totals the server has not seen. */ unsent: GameId[] }
const KEY = 'einsun-ai-stats';

function load(): Kept {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Kept | null;
    if (kept) return kept;
  } catch { /* Start again. */ }
  return { device: crypto.randomUUID(), games: {}, unsent: [] };
}
const save = (k: Kept) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(k));
  } catch { /* Totals are only a convenience. */ }
};

export const aiTotals = () => load().games;

/** Counts a finished game against the AI on this device. */
export function countAiGame(game: GameId, won: boolean | null) {
  if (!MEMBERS) return;
  const k = load();
  const t = k.games[game] ?? { wins: 0, losses: 0, draws: 0 };
  const key = won === null ? 'draws' : won ? 'wins' : 'losses';
  save({ ...k, games: { ...k.games, [game]: { ...t, [key]: t[key] + 1 } }, unsent: [...new Set([...k.unsent, game])] });
  void sendAiTotals();
}

/** Sends this device's totals, so a member keeps them. Sending twice is harmless, because the totals replace each other. */
export async function sendAiTotals(all = false): Promise<void> {
  if (!ONLINE_URL || !(await memberToken().catch(() => null))) return;
  const { device, games, unsent } = load();
  for (const game of all ? (Object.keys(games) as GameId[]) : unsent) {
    const totals = games[game]!;
    if (!(await api('PUT', 'me/ai', { device, game, ...totals }).then(() => true, () => false))) return;
    const now = load();
    if (JSON.stringify(now.games[game]) === JSON.stringify(totals)) save({ ...now, unsent: now.unsent.filter((g) => g !== game) });
  }
}

/** The account keeps the totals after signing out, so the next person on this device starts from nothing. */
export const forgetAiTotals = () => localStorage.removeItem(KEY);
