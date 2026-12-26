import type { Result } from '@go-sensei/board';
import { DAY } from '../shared.ts';
import { database } from './database.ts';

export type MatchKind = 'ranked' | 'casual';

/** A finished online game, as the room that ran it reports it. */
export interface FinishedMatch {
  /** Unique for ever, so a repeated report is counted once. */
  id: string;
  game: string;
  kind: MatchKind;
  /** Members by side; null for a guest. */
  players: readonly [string | null, string | null];
  result: Result;
  seconds: number;
  ended: number;
}

export const START_RATING = 1200;
/** Elo with the same step for everyone, rounded to whole points. */
const STEP = 32;
export function eloChange(mine: number, theirs: number, score: 0 | 0.5 | 1): number {
  return Math.round(STEP * (score - 1 / (1 + 10 ** ((theirs - mine) / 400))));
}

/** Months follow Thai time, like the rest of the app. */
export const monthOf = (at: number) => new Date(at + 7 * 3_600_000).toISOString().slice(0, 7);

/** Stores the result, both ratings and the totals in one transaction. Safe to repeat. Returns the rating changes by side. */
export async function recordMatch(d1: D1Database, m: FinishedMatch): Promise<[number, number] | null> {
  const [a, b] = m.players;
  if (!a && !b) return null;
  const db = await database(d1);
  const score = (side: 0 | 1) => (m.result.winner === null ? 0.5 : m.result.winner === side ? 1 : 0);
  let change: [number | null, number | null] = [null, null];
  const ranked = m.kind === 'ranked' && a && b;
  if (ranked) {
    const { results } = await db.prepare('SELECT user, rating FROM ratings WHERE game = ? AND user IN (?, ?)').bind(m.game, a, b).all<{ user: string; rating: number }>();
    const rating = (u: string) => results.find((r) => r.user === u)?.rating ?? START_RATING;
    const gain = eloChange(rating(a), rating(b), score(0));
    change = [gain, -gain];
  }
  const fresh = 'EXISTS (SELECT 1 FROM matches WHERE id = ? AND counted = 0) AND EXISTS (SELECT 1 FROM users WHERE id = ?)';
  const steps = [
    db.prepare('INSERT OR IGNORE INTO matches VALUES (?, ?, ?, (SELECT id FROM users WHERE id = ?), (SELECT id FROM users WHERE id = ?), ?, ?, ?, ?, ?, ?, 0)')
      .bind(m.id, m.game, m.kind, a, b, m.result.winner, m.result.reason, change[0], change[1], m.seconds, m.ended),
  ];
  for (const side of [0, 1] as const) {
    const user = m.players[side];
    if (!user) continue;
    const s = score(side);
    steps.push(db.prepare(`INSERT INTO stats SELECT ?, ?, ?, ?, ?, ?, ? WHERE ${fresh}
      ON CONFLICT DO UPDATE SET wins = wins + excluded.wins, losses = losses + excluded.losses, draws = draws + excluded.draws, seconds = seconds + excluded.seconds`)
      .bind(user, m.game, m.kind, +(s === 1), +(s === 0), +(s === 0.5), m.seconds, m.id, user));
    if (!ranked) continue;
    steps.push(
      db.prepare(`INSERT INTO ratings SELECT ?, ?, ?, 1, ? WHERE ${fresh} ON CONFLICT DO UPDATE SET rating = rating + ?, played = played + 1, last = excluded.last`)
        .bind(user, m.game, START_RATING + change[side]!, m.ended, m.id, user, change[side]),
      db.prepare(`INSERT OR IGNORE INTO activity SELECT ?, ?, ? WHERE ${fresh}`).bind(m.game, monthOf(m.ended), user, m.id, user),
    );
  }
  steps.push(db.prepare('UPDATE matches SET counted = 1 WHERE id = ?').bind(m.id));
  await db.batch(steps);
  if (!ranked) return null;
  // Read back, because a repeated report must show the change that was really made.
  const kept = await db.prepare('SELECT change_a AS a, change_b AS b FROM matches WHERE id = ?').bind(m.id).first<{ a: number; b: number }>();
  return kept && [kept.a, kept.b];
}

/** Single results are kept for 90 days and totals for as long as the account. Runs once a day. */
export async function cleanUp(d1: D1Database, now: number): Promise<void> {
  const db = await database(d1);
  await db.batch([
    db.prepare('DELETE FROM matches WHERE ended < ?').bind(now - 90 * DAY),
    db.prepare('DELETE FROM sittings WHERE ended < ?').bind(now - 90 * DAY),
    db.prepare('DELETE FROM reports WHERE at < ?').bind(now - 90 * DAY),
    db.prepare('DELETE FROM activity WHERE month < ?').bind(monthOf(now - 400 * DAY)),
  ]);
}
