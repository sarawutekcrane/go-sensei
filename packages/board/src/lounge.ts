import type { Person, RoomSettings } from './room.ts';

/** How a player wants to be matched: with anyone, with someone of similar rating, or in a rated game. */
export type SeekMode = 'random' | 'skill' | 'ranked';

/** What the app sends to the lounge, the one place that knows who is online and looking for a game. */
export type LoungeIn =
  /** `name` is a guest's nickname, `member` a sign-in token. */
  | { type: 'hello'; name?: string; member?: string }
  | { type: 'seek'; game: string; mode: SeekMode }
  | { type: 'cancel' }
  | { type: 'invite'; friend: string; game: string; code: string };

export type LoungeOut =
  /** Friends who are online now. */
  | { type: 'online'; friends: string[] }
  /** The friend list changed; the app should read it again. */
  | { type: 'friends' }
  /** `mode` is what is really looked for: without enough statistics, "skill" becomes "random". */
  | { type: 'seeking'; game: string; mode: SeekMode }
  | { type: 'matched'; game: string; code: string; token: string }
  | { type: 'invited'; from: Person; game: string; code: string }
  | { type: 'refused'; reason: 'sign-in' | 'full-today' | 'full-bots' | 'paused' | 'offline' | 'too-fast' };

/** A room anyone may join. */
export interface OpenRoom { game: string; code: string; settings: RoomSettings; host: string | null; at: number; /** The host's place on the matchmaker's scale; card tables only. */ skill?: number | null; /** Go's board size. */ size?: number }

export interface Seeker { id: string; user: string | null; game: string; mode: SeekMode; rating: number; since: number }

/** The clock and waiting time of matched games, fixed so that both players know them. */
export const MATCHED: Record<'casual' | 'ranked', RoomSettings> = {
  casual: { time: 600, grace: 60 },
  ranked: { time: 600, grace: 60, ranked: true },
};

/** The accepted rating difference grows while a player waits, and after a minute anyone will do. */
export const span = (waited: number) => (waited >= 60_000 ? Infinity : 100 + Math.floor(waited / 5_000) * 50);

const fits = (a: Seeker, b: Seeker, now: number) => {
  if (a.game !== b.game || (a.user !== null && a.user === b.user)) return false;
  if ((a.mode === 'ranked') !== (b.mode === 'ranked')) return false;
  if (a.mode === 'random' && b.mode === 'random') return true;
  // Each player's own wish counts: a random seeker accepts any difference.
  const limit = Math.min(...[a, b].map((s) => (s.mode === 'random' ? Infinity : span(now - s.since))));
  return Math.abs(a.rating - b.rating) <= limit;
};

/** The best open table for someone, longest open first, or null. A table whose host has no statistics yet takes anyone. */
export function tableFor(s: Seeker, tables: readonly OpenRoom[], now: number): OpenRoom | null {
  const gap = (r: OpenRoom) => (s.mode === 'random' || r.skill == null ? 0 : Math.abs(r.skill - s.rating));
  return tables.filter((r) => r.game === s.game && gap(r) <= span(now - s.since)).sort((a, b) => gap(a) - gap(b) || a.at - b.at)[0] ?? null;
}

/** Pairs the waiting players, longest wait first, each with the closest rating that fits. */
export function pairUp(seekers: readonly Seeker[], now: number): [Seeker, Seeker][] {
  const waiting = [...seekers].sort((a, b) => a.since - b.since);
  const pairs: [Seeker, Seeker][] = [];
  while (waiting.length > 1) {
    const a = waiting.shift()!;
    const best = waiting.filter((b) => fits(a, b, now)).sort((x, y) => Math.abs(x.rating - a.rating) - Math.abs(y.rating - a.rating))[0];
    if (!best) continue;
    waiting.splice(waiting.indexOf(best), 1);
    pairs.push([a, best]);
  }
  return pairs;
}
