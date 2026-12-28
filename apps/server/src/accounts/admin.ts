import { DAY } from '../shared.ts';
import type { ApiEnv } from './api.ts';
import { identify } from './auth.ts';
import { TABLES, database } from './database.ts';

/** What the room counter knows about today. */
export interface Usage { rooms: number; steps: number }
/** Problems by day and kind, counted without any details. */
export type Problems = Record<string, Record<string, number>>;

export interface AdminLinks {
  usage(): Promise<Usage>;
  problems(): Promise<Problems>;
  /** People connected to the lounge, and rooms waiting there for players. */
  lounge(): Promise<{ guests: number; open: number }>;
}
export interface AdminEnv extends ApiEnv { ROOM_BUDGET: number; STEP_BUDGET: number }

/** Share of a daily budget from which the owner is warned and what is not essential stops. */
export const NEARLY = 0.8;

const GAMES = ['go', 'othello', 'checkers', 'makruk', 'chess', 'poker', 'dummy', 'pokdeng', 'bingo'];

export async function isOwner(token: string, env: ApiEnv): Promise<boolean> {
  return env.OWNER !== '' && (await identify(token, env))?.sub === env.OWNER;
}

/** Games whose new online rooms the owner has paused. Kept for a minute, so that a pause costs almost no reads. */
let paused: { at: number; games: ReadonlySet<string> } | null = null;
export async function pausedGames(env: ApiEnv): Promise<ReadonlySet<string>> {
  if (paused && Date.now() - paused.at < 60_000) return paused.games;
  try {
    const { results } = await (await database(env.DB)).prepare('SELECT game FROM paused').all<{ game: string }>();
    paused = { at: Date.now(), games: new Set(results.map((r) => r.game)) };
  } catch {
    // Games stay open when the database does not answer.
    paused = { at: Date.now(), games: paused?.games ?? new Set() };
  }
  return paused.games;
}

/** The owner's page: what is running, how much of the day's budget is used, and what needs a decision. */
export async function adminRoute(request: Request, path: readonly string[], env: AdminEnv, links: AdminLinks, body: () => Promise<Record<string, unknown> | null>): Promise<Response> {
  const missing = () => Response.json({ error: 'missing' }, { status: 404 });
  const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  // Everyone else gets the same answer as for an address that does not exist.
  if (!token || !(await isOwner(token, env))) return missing();
  const db = await database(env.DB);
  const [action, ...rest] = path;
  if (rest.length > 0) return missing();
  if (action === undefined && request.method === 'GET') {
    const week = Date.now() - 7 * DAY;
    const [members, games, tables, reports, pairs, off] = await db.batch([
      db.prepare('SELECT COUNT(*) AS members, COALESCE(SUM(created > ?), 0) AS fresh FROM users').bind(week),
      db.prepare('SELECT game, COUNT(*) AS n FROM matches WHERE ended > ? GROUP BY game').bind(week),
      db.prepare('SELECT game, SUM(hands) AS n FROM sittings WHERE ended > ? GROUP BY game').bind(week),
      db.prepare('SELECT r.id, r.reason, r.at, r.about, u.name, (SELECT COUNT(DISTINCT x.by) FROM reports x WHERE x.about = r.about) AS people FROM reports r JOIN users u ON u.id = r.about WHERE r.done = 0 ORDER BY r.at DESC LIMIT 50'),
      // Two members who keep playing ranked against each other may be moving rating on purpose. This only points it out.
      db.prepare(`SELECT game, a.name AS one, b.name AS two, COUNT(*) AS n FROM matches m JOIN users a ON a.id = MIN(m.a, m.b) JOIN users b ON b.id = MAX(m.a, m.b)
        WHERE m.kind = 'ranked' AND m.ended > ? GROUP BY game, MIN(m.a, m.b), MAX(m.a, m.b) HAVING n >= 10 ORDER BY n DESC LIMIT 20`).bind(week),
      db.prepare('SELECT game FROM paused'),
    ]);
    const [usage, problems, lounge] = await Promise.all([links.usage(), links.problems(), links.lounge()]);
    return Response.json({
      ...(members!.results[0] as object), games: [...games!.results, ...tables!.results], reports: reports!.results, pairs: pairs!.results,
      paused: (off!.results as { game: string }[]).map((r) => r.game), problems, lounge,
      budget: { rooms: { used: usage.rooms, limit: env.ROOM_BUDGET }, steps: { used: usage.steps, limit: env.STEP_BUDGET } },
    });
  }
  if (action === 'report' && request.method === 'PUT') {
    const id = (await body())?.id;
    if (typeof id !== 'string') return missing();
    await db.prepare('UPDATE reports SET done = 1 WHERE id = ?').bind(id).run();
    return Response.json({ ok: true });
  }
  if (action === 'game' && request.method === 'PUT') {
    const { game, on } = (await body()) ?? {};
    if (typeof game !== 'string' || !GAMES.includes(game) || typeof on !== 'boolean') return missing();
    await db.prepare(on ? 'DELETE FROM paused WHERE game = ?' : 'INSERT OR IGNORE INTO paused VALUES (?)').bind(game).run();
    paused = null;
    return Response.json({ ok: true });
  }
  if (action === 'backup' && request.method === 'GET') {
    // One transaction, so that the tables fit together.
    const all = await db.batch(TABLES.map((table) => db.prepare(`SELECT * FROM ${table}`)));
    return Response.json({ made: new Date().toISOString(), tables: Object.fromEntries(TABLES.map((table, i) => [table, all[i]!.results])) });
  }
  return missing();
}
