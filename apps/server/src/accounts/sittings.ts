import { database } from './database.ts';

/** With people only, or with computer players in the hand. */
export type CardKind = 'casual' | 'mixed';

/** What a member did at one card table, from sitting down to getting up. */
export interface Sitting {
  /** Unique for ever, so a repeated report is counted once. */
  id: string;
  user: string;
  game: string;
  kind: CardKind;
  hands: number;
  wins: number;
  draws: number;
  gain: number;
  seconds: number;
  ended: number;
}

/** Adds sittings to the totals, each once. Safe to repeat. */
export async function recordSittings(d1: D1Database, sittings: readonly Sitting[]): Promise<void> {
  const db = await database(d1);
  const fresh = 'WHERE EXISTS (SELECT 1 FROM users WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM sittings WHERE id = ?)';
  await db.batch(sittings.flatMap((s) => [
    db.prepare(`INSERT INTO card_stats SELECT ?, ?, ?, ?, ?, ?, ? ${fresh}
      ON CONFLICT DO UPDATE SET hands = hands + excluded.hands, wins = wins + excluded.wins, draws = draws + excluded.draws, gain = gain + excluded.gain`)
      .bind(s.user, s.game, s.kind, s.hands, s.wins, s.draws, s.gain, s.user, s.id),
    db.prepare(`INSERT INTO sittings SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ? ${fresh}`)
      .bind(s.id, s.user, s.game, s.kind, s.hands, s.wins, s.draws, s.gain, s.seconds, s.ended, s.user, s.id),
  ]));
}

/** Hands before the statistics say anything about skill. */
const ENOUGH: Record<string, number> = { poker: 50, dummy: 10 };
/** What an average gain for a hand is worth on the matchmaker's scale, where 100 is the first difference it accepts. */
const WEIGHT: Record<string, number> = { poker: 400, dummy: 8 };

/** A member's place on the matchmaker's scale, or null while there are too few hands. It is never shown and is not a rating. */
export async function skillOf(d1: D1Database, user: string, game: string): Promise<number | null> {
  const db = await database(d1);
  const all = await db.prepare('SELECT SUM(hands) AS hands, SUM(gain) AS gain FROM card_stats WHERE user = ? AND game = ?').bind(user, game).first<{ hands: number | null; gain: number }>();
  const enough = ENOUGH[game] ?? Infinity;
  if (!all?.hands || all.hands < enough) return null;
  // Few hands say little, so their average is drawn towards the middle.
  const mean = all.gain / (all.hands + enough);
  return Math.round(1200 + Math.max(-600, Math.min(600, mean * WEIGHT[game]!)));
}
