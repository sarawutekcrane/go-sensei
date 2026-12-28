import { newCode, readBody } from '../shared.ts';
import { isOwner } from './admin.ts';
import { identify, type AuthEnv, type Identity } from './auth.ts';
import { database } from './database.ts';
import { START_RATING, monthOf } from './results.ts';

export interface ApiEnv extends AuthEnv {
  DB: D1Database;
  /** "on" lets people sign in. Anything else closes every address for members and the owner, and nobody has a member's id. */
  MEMBERS?: string;
  /** The owner's id at the sign-in provider, or empty while there is no owner's page. */
  OWNER: string;
}

/** Games that have a rating and a leaderboard. */
export const RATED = new Set(['go', 'othello', 'checkers', 'makruk', 'chess']);
const PLAYED = new Set(['go', 'othello', 'checkers', 'makruk', 'chess', 'poker', 'dummy']);
export const AVATARS = new Set(['go', 'othello', 'checkers', 'makruk', 'chess', 'poker', 'dummy', 'red', 'orange', 'green', 'blue', 'purple', 'photo']);
const REASONS = new Set(['cheating', 'stalling', 'name', 'other']);
const MAX_FRIENDS = 100;
const ID = /^[A-HJ-NP-Z2-9]{10}$/;

export interface User { id: string; name: string; avatar: string; picture: string | null; open: number }
interface CardTally { game: string; kind: string; hands: number; wins: number; draws: number; gain: number }
interface Tally { game: string; kind: string; wins: number; losses: number; draws: number }

const problem = (error: string, status: number) => Response.json({ error }, { status });
const text = (v: unknown) => (typeof v === 'string' ? v : '');
/** Only the player's own Google picture may be shown, never an address someone typed. */
const photo = (u: Pick<User, 'avatar' | 'picture'>) => (u.avatar === 'photo' && u.picture ? u.picture : null);
const card = (u: User) => ({ id: u.id, name: u.name, avatar: u.avatar === 'photo' && !u.picture ? 'blue' : u.avatar, photo: photo(u) });

/** 2 to 20 visible characters. */
export function readName(v: unknown): string | null {
  const name = text(v).normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim();
  const length = [...name].length;
  return length >= 2 && length <= 20 ? name : null;
}

const picture = (who: Identity) => (who.picture && /^https:\/\/lh3\.googleusercontent\.com\/[\w\-./=]+$/.test(who.picture) ? who.picture : null);

/** The member behind a token, created on the first visit. */
export async function memberOf(token: string, env: ApiEnv): Promise<User | null> {
  const who = await identify(token, env);
  if (!who) return null;
  const db = await database(env.DB);
  const find = () => db.prepare('SELECT id, name, avatar, picture, open FROM users WHERE sub = ?').bind(who.sub).first<User>();
  const old = await find();
  if (old) {
    if (old.picture === picture(who)) return old;
    await db.prepare('UPDATE users SET picture = ? WHERE id = ?').bind(picture(who), old.id).run();
    return { ...old, picture: picture(who) };
  }
  const id = newCode();
  await db.prepare('INSERT OR IGNORE INTO users (id, sub, name, avatar, picture, created) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(id, who.sub, readName(who.name) ?? `Player ${id.slice(0, 4)}`, 'blue', picture(who), Date.now()).run();
  return find();
}

export async function ratingOf(env: ApiEnv, user: string, game: string): Promise<number> {
  const db = await database(env.DB);
  return (await db.prepare('SELECT rating FROM ratings WHERE user = ? AND game = ?').bind(user, game).first<{ rating: number }>())?.rating ?? START_RATING;
}

/** Friends who agreed, for showing who is online. */
export async function friendsOf(env: ApiEnv, user: string): Promise<string[]> {
  const db = await database(env.DB);
  const { results } = await db.prepare("SELECT other FROM friends WHERE user = ? AND state = 'friend' LIMIT ?").bind(user, MAX_FRIENDS).all<{ other: string }>();
  return results.map((r) => r.other);
}

/** Totals by game and kind of opponent, with games against the AI kept apart. */
async function record(db: D1Database, user: string) {
  const [ratings, stats, ai, cards] = await db.batch([
    db.prepare('SELECT game, rating, played FROM ratings WHERE user = ?').bind(user),
    db.prepare('SELECT game, kind, wins, losses, draws FROM stats WHERE user = ?').bind(user),
    db.prepare("SELECT game, 'ai' AS kind, SUM(wins) AS wins, SUM(losses) AS losses, SUM(draws) AS draws FROM ai_stats WHERE user = ? GROUP BY game").bind(user),
    db.prepare('SELECT game, kind, hands, wins, draws, gain FROM card_stats WHERE user = ?').bind(user),
  ]);
  return { ratings: ratings!.results, stats: [...stats!.results, ...ai!.results] as Tally[], cards: cards!.results as CardTally[] };
}

/** Leaderboards are read often and change slowly, so one answer serves everyone for a minute. */
const boards = new Map<string, { at: number; body: unknown }>();
async function leaderboard(env: ApiEnv, game: string, monthly: boolean) {
  const key = `${game}/${monthly}`;
  const kept = boards.get(key);
  if (kept && Date.now() - kept.at < 60_000) return kept.body;
  const db = await database(env.DB);
  const query = monthly
    ? db.prepare('SELECT u.id, u.name, u.avatar, u.picture, u.open, r.rating, r.played FROM activity a JOIN ratings r ON r.user = a.user AND r.game = a.game JOIN users u ON u.id = a.user WHERE a.game = ? AND a.month = ? ORDER BY r.rating DESC, r.played DESC, u.id LIMIT 50').bind(game, monthOf(Date.now()))
    : db.prepare('SELECT u.id, u.name, u.avatar, u.picture, u.open, r.rating, r.played FROM ratings r JOIN users u ON u.id = r.user WHERE r.game = ? ORDER BY r.rating DESC, r.played DESC, u.id LIMIT 50').bind(game);
  const { results } = await query.all<User & { rating: number; played: number }>();
  const body = { players: results.map((u) => ({ ...card(u), rating: u.rating, played: u.played })) };
  boards.set(key, { at: Date.now(), body });
  return body;
}

/** Everything about members, friends and rankings. Returns null when the path is not one of these. */
export async function accountRoute(request: Request, path: readonly string[], env: ApiEnv, changed: (users: string[]) => void): Promise<Response | null> {
  const [area, id, extra] = path;
  if (!['me', 'friends', 'players', 'leaderboard', 'reports'].includes(area ?? '') || extra !== undefined) return null;
  const { method } = request;
  if (area === 'leaderboard') return id && RATED.has(id) && method === 'GET' ? Response.json(await leaderboard(env, id, new URL(request.url).searchParams.has('month'))) : problem('missing', 404);

  const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  const me = token ? await memberOf(token, env) : null;
  if (!me) return problem('sign-in', 401);
  const db = await database(env.DB);
  const body = method === 'GET' || method === 'DELETE' ? {} : (await readBody(request)) ?? {};

  if (area === 'me') {
    if (!id && method === 'GET') return Response.json({ ...card(me), hasPhoto: !!me.picture, open: !!me.open, owner: await isOwner(token!, env), ...(await record(db, me.id)) });
    if (!id && method === 'PUT') {
      const name = readName(body.name);
      const avatar = text(body.avatar);
      if (!name || !AVATARS.has(avatar) || (avatar === 'photo' && !me.picture)) return problem('invalid', 400);
      await db.prepare('UPDATE users SET name = ?, avatar = ?, open = ? WHERE id = ?').bind(name, avatar, body.open === false ? 0 : 1, me.id).run();
      boards.clear();
      return Response.json({ ok: true });
    }
    if (!id && method === 'DELETE') {
      const friends = await friendsOf(env, me.id);
      // Results stay for the other player, without a link to this person.
      await db.batch([
        ...['ratings', 'activity', 'stats', 'ai_stats', 'card_stats', 'sittings'].map((table) => db.prepare(`DELETE FROM ${table} WHERE user = ?`).bind(me.id)),
        db.prepare('DELETE FROM friends WHERE user = ? OR other = ?').bind(me.id, me.id),
        db.prepare('DELETE FROM reports WHERE by = ? OR about = ?').bind(me.id, me.id),
        db.prepare('UPDATE matches SET a = NULL WHERE a = ?').bind(me.id),
        db.prepare('UPDATE matches SET b = NULL WHERE b = ?').bind(me.id),
        db.prepare('DELETE FROM users WHERE id = ?').bind(me.id),
      ]);
      boards.clear();
      changed(friends);
      return Response.json({ ok: true });
    }
    if (id === 'matches' && method === 'GET') {
      const { results } = await db.prepare(`SELECT m.id, m.game, m.kind, m.winner, m.reason, m.seconds, m.ended, m.a = ?1 AS first, IIF(m.a = ?1, m.change_a, m.change_b) AS change, u.name AS rival
        FROM matches m LEFT JOIN users u ON u.id = IIF(m.a = ?1, m.b, m.a) WHERE m.id IN (SELECT id FROM matches WHERE a = ?1 UNION SELECT id FROM matches WHERE b = ?1) ORDER BY m.ended DESC LIMIT 50`).bind(me.id).all();
      const { results: sittings } = await db.prepare('SELECT id, game, kind, hands, wins, gain, seconds, ended FROM sittings WHERE user = ? ORDER BY ended DESC LIMIT 50').bind(me.id).all();
      return Response.json({ sittings, matches: results.map((m) => ({ ...m, won: m.winner === null ? null : (m.winner === 0) === !!m.first })) });
    }
    if (id === 'ai' && method === 'PUT') {
      const device = text(body.device);
      const game = text(body.game);
      const counts = [body.wins, body.losses, body.draws];
      if (!/^[\w-]{16,40}$/.test(device) || !PLAYED.has(game) || !counts.every((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 1e6)) return problem('invalid', 400);
      const known = await db.prepare('SELECT COUNT(DISTINCT device) AS n FROM ai_stats WHERE user = ? AND device <> ?').bind(me.id, device).first<{ n: number }>();
      if ((known?.n ?? 0) >= 10) return problem('invalid', 400);
      await db.prepare('INSERT INTO ai_stats VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET wins = excluded.wins, losses = excluded.losses, draws = excluded.draws').bind(me.id, device, game, ...counts).run();
      return Response.json({ ok: true });
    }
    return problem('missing', 404);
  }

  if (area === 'friends') {
    if (!id && method === 'GET') {
      const { results } = await db.prepare('SELECT u.id, u.name, u.avatar, u.picture, u.open, f.state FROM friends f JOIN users u ON u.id = f.other WHERE f.user = ? ORDER BY u.name LIMIT 300').bind(me.id).all<User & { state: string }>();
      return Response.json({ friends: results.map((u) => ({ ...card(u), state: u.state })) });
    }
    const other = (id ?? '').toUpperCase();
    if (!ID.test(other) || other === me.id) return problem('missing', 404);
    const [exists, mine, theirs, count] = await db.batch<{ id?: string; state?: string; n?: number }>([
      db.prepare('SELECT id FROM users WHERE id = ?').bind(other),
      db.prepare('SELECT state FROM friends WHERE user = ? AND other = ?').bind(me.id, other),
      db.prepare('SELECT state FROM friends WHERE user = ? AND other = ?').bind(other, me.id),
      db.prepare("SELECT COUNT(*) AS n FROM friends WHERE user = ? AND state <> 'blocked'").bind(me.id),
    ]);
    if (exists!.results.length === 0) return problem('missing', 404);
    const now = Date.now();
    const set = (user: string, about: string, state: string) => db.prepare('INSERT INTO friends VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET state = excluded.state, at = excluded.at').bind(user, about, state, now);
    const state = mine!.results[0]?.state;
    const reverse = theirs!.results[0]?.state;
    if (method === 'DELETE') {
      // Also takes back a request, declines one, or ends a block. A block by the other person stays.
      await db.batch([
        db.prepare('DELETE FROM friends WHERE user = ? AND other = ?').bind(me.id, other),
        db.prepare("DELETE FROM friends WHERE user = ? AND other = ? AND state <> 'blocked'").bind(other, me.id),
      ]);
    } else if (method === 'PUT' && body.block === true) {
      await db.batch([set(me.id, other, 'blocked'), db.prepare("DELETE FROM friends WHERE user = ? AND other = ? AND state <> 'blocked'").bind(other, me.id)]);
    } else if (method === 'PUT') {
      if ((count!.results[0]?.n ?? 0) >= MAX_FRIENDS && !state) return problem('too-many-friends', 409);
      // Someone who blocked this member is not revealed; the request simply stays unanswered.
      if (reverse === 'blocked') await set(me.id, other, 'asked').run();
      else if (state === 'asking') await db.batch([set(me.id, other, 'friend'), set(other, me.id, 'friend')]);
      else if (state !== 'friend') await db.batch([set(me.id, other, 'asked'), set(other, me.id, 'asking')]);
    } else return problem('missing', 404);
    changed([me.id, other]);
    return Response.json({ ok: true });
  }

  if (area === 'players' && id && ID.test(id) && method === 'GET') {
    const u = await db.prepare('SELECT id, name, avatar, picture, open FROM users WHERE id = ?').bind(id).first<User>();
    if (!u) return problem('missing', 404);
    const { ratings, stats, cards } = await record(db, id);
    const shown = u.open || u.id === me.id;
    return Response.json({ ...card(u), ratings, stats: shown ? stats : null, cards: shown ? cards : null });
  }

  if (area === 'reports' && !id && method === 'POST') {
    const about = text(body.player);
    const reason = text(body.reason);
    if (!ID.test(about) || about === me.id || !REASONS.has(reason)) return problem('invalid', 400);
    // One report per person, reason and day.
    await db.prepare('INSERT OR IGNORE INTO reports (id, by, about, reason, at) SELECT ?, ?, id, ?, ? FROM users WHERE id = ?')
      .bind(`${me.id}/${about}/${reason}/${Math.floor(Date.now() / 86_400_000)}`, me.id, reason, Date.now(), about).run();
    return Response.json({ ok: true });
  }
  return problem('missing', 404);
}
