import { DurableObject } from 'cloudflare:workers';
import { MATCHED, pairUp, type LoungeIn, type LoungeOut, type OpenRoom, type Person, type Player, type SeekMode, type Seeker } from '@go-sensei/board';
import { CLOSE_DENIED, CLOSE_TOO_FAST } from '@go-sensei/online';
import { RATED, friendsOf, memberOf, ratingOf, type ApiEnv } from './accounts/api.ts';
import type { RoomStub } from './board-room.ts';
import { MAX_MESSAGES, WINDOW, newCode, newToken } from './shared.ts';

export interface LoungeEnv extends ApiEnv {
  roomOf(game: string, code: string): RoomStub | null;
  takeRoom(): Promise<boolean>;
}

/** What is remembered about a connection while the lounge sleeps. Cloudflare limits it to 16 KB. */
interface Guest {
  id: string;
  user: Person | null;
  friends: string[];
  seek: { game: string; mode: SeekMode; rating: number; since: number } | null;
}

const MAX_GUESTS = 1000;
/** Players who wait are compared again this often, because the accepted rating difference grows. */
const AGAIN = 5_000;
const LISTED = 50;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
function read(data: unknown): LoungeIn | null {
  if (typeof data !== 'string' || data.length > 5_000) return null;
  let v: unknown;
  try {
    v = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isObject(v)) return null;
  const { type, member, game, mode, friend, code } = v;
  if (type === 'hello') return member === undefined || typeof member === 'string' ? { type, ...(member !== undefined && { member }) } : null;
  if (type === 'cancel') return { type };
  if (typeof game !== 'string') return null;
  if (type === 'seek') return mode === 'random' || mode === 'skill' || mode === 'ranked' ? { type, game, mode } : null;
  if (type === 'invite') return typeof friend === 'string' && typeof code === 'string' ? { type, friend, game, code } : null;
  return null;
}

/**
 * The one place that knows who is online: it shows friends to each other, passes on invitations, pairs players and
 * lists open rooms. It keeps nothing about people on disk, and sleeps while nobody does anything.
 */
export function lounge<E extends ApiEnv>(links: (env: E) => Pick<LoungeEnv, 'roomOf' | 'takeRoom'>) {
  return class extends DurableObject<E> {
    traffic = new WeakMap<WebSocket, { from: number; count: number }>();
    busy = new WeakMap<WebSocket, Promise<void>>();

    constructor(ctx: DurableObjectState, env: E) {
      super(ctx, env);
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }

    override async fetch(): Promise<Response> {
      if (this.ctx.getWebSockets().length >= MAX_GUESTS) return new Response(null, { status: 503 });
      const { 0: client, 1: server } = new WebSocketPair();
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    guests(): [WebSocket, Guest][] {
      return this.ctx.getWebSockets().flatMap((ws) => {
        const g = ws.deserializeAttachment() as Guest | null;
        return g && ws.readyState === WebSocket.OPEN ? [[ws, g] as [WebSocket, Guest]] : [];
      });
    }

    say(ws: WebSocket, message: LoungeOut) {
      try {
        ws.send(JSON.stringify(message));
      } catch { /* Already closing. */ }
    }

    /** Tells these members which of their friends are online. */
    showOnline(users: ReadonlySet<string>, leaving?: WebSocket) {
      const all = this.guests().filter(([ws]) => ws !== leaving);
      const online = new Set(all.flatMap(([, g]) => (g.user ? [g.user.id] : [])));
      for (const [ws, g] of all) if (g.user && users.has(g.user.id)) this.say(ws, { type: 'online', friends: g.friends.filter((f) => online.has(f)) });
    }

    override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
      const now = Date.now();
      const seen = this.traffic.get(ws);
      const traffic = seen && now - seen.from < WINDOW ? seen : { from: now, count: 0 };
      this.traffic.set(ws, traffic);
      if (++traffic.count > MAX_MESSAGES) return ws.close(CLOSE_TOO_FAST);
      const m = read(data);
      if (!m) return ws.close(CLOSE_DENIED);
      // Checking who someone is takes a moment, so one player's messages wait for each other.
      const turn = (this.busy.get(ws) ?? Promise.resolve()).then(() => this.handle(ws, m));
      this.busy.set(ws, turn.catch(() => undefined));
      await turn;
    }

    async handle(ws: WebSocket, m: LoungeIn) {
      const guest = ws.deserializeAttachment() as Guest | null;
      if (m.type === 'hello') {
        const member = m.member ? await memberOf(m.member, this.env) : null;
        if (m.member && !member) return this.say(ws, { type: 'refused', reason: 'sign-in' });
        const friends = member ? await friendsOf(this.env, member.id) : [];
        ws.serializeAttachment({ id: guest?.id ?? newCode(), user: member && { id: member.id, name: member.name, rating: null }, friends, seek: null } satisfies Guest);
        if (member) this.showOnline(new Set([member.id, ...friends]));
        return;
      }
      if (!guest) return ws.close(CLOSE_DENIED);
      if (m.type === 'cancel') return ws.serializeAttachment({ ...guest, seek: null } satisfies Guest);
      if (m.type === 'invite') {
        if (!guest.user || !guest.friends.includes(m.friend)) return this.say(ws, { type: 'refused', reason: 'sign-in' });
        const there = this.guests().filter(([, g]) => g.user?.id === m.friend);
        if (there.length === 0) return this.say(ws, { type: 'refused', reason: 'offline' });
        for (const [other] of there) this.say(other, { type: 'invited', from: guest.user, game: m.game, code: m.code });
        return;
      }
      if (!links(this.env).roomOf(m.game, 'A'.repeat(10))) return ws.close(CLOSE_DENIED);
      if (m.mode === 'ranked' && (!guest.user || !RATED.has(m.game))) return this.say(ws, { type: 'refused', reason: 'sign-in' });
      const rating = guest.user ? await ratingOf(this.env, guest.user.id, m.game) : 1200;
      // A member waits on one device at a time.
      if (guest.user) for (const [other, g] of this.guests()) if (other !== ws && g.user?.id === guest.user.id && g.seek) other.serializeAttachment({ ...g, seek: null } satisfies Guest);
      ws.serializeAttachment({ ...guest, seek: { game: m.game, mode: m.mode, rating, since: Date.now() } } satisfies Guest);
      this.say(ws, { type: 'seeking', game: m.game, mode: m.mode });
      await this.match();
    }

    async match() {
      const now = Date.now();
      const waiting = new Map(this.guests().flatMap(([ws, g]) => (g.seek ? [[g.id, { ws, g }] as const] : [])));
      const seekers: Seeker[] = [...waiting].map(([id, { g }]) => ({ id, user: g.user?.id ?? null, ...g.seek! }));
      const pairs = pairUp(seekers, now);
      // Taken out of the queue before anything waits, so nobody is paired twice.
      for (const s of pairs.flat()) {
        const { ws, g } = waiting.get(s.id)!;
        ws.serializeAttachment({ ...g, seek: null } satisfies Guest);
      }
      if (seekers.length > pairs.length * 2) await this.ctx.storage.setAlarm(now + AGAIN);
      for (const [a, b] of pairs) await this.start(waiting.get(a.id)!, waiting.get(b.id)!, a, b);
    }

    async start(one: { ws: WebSocket; g: Guest }, two: { ws: WebSocket; g: Guest }, a: Seeker, b: Seeker) {
      const { roomOf, takeRoom } = links(this.env);
      const say = (m: LoungeOut) => [one.ws, two.ws].forEach((ws) => this.say(ws, m));
      if (!(await takeRoom())) return say({ type: 'refused', reason: 'full-today' });
      const ranked = a.mode === 'ranked';
      const person = (g: Guest, s: Seeker): Person | null => g.user && { ...g.user, rating: RATED.has(a.game) ? s.rating : null };
      const tokens: [string, string] = [newToken(), newToken()];
      const first = (crypto.getRandomValues(new Uint8Array(1))[0]! % 2) as Player;
      for (;;) {
        const code = newCode();
        if (!(await roomOf(a.game, code)!.createMatch(code, MATCHED[ranked ? 'ranked' : 'casual'], first, tokens, [person(one.g, a), person(two.g, b)]))) continue;
        this.say(one.ws, { type: 'matched', game: a.game, code, token: tokens[0] });
        this.say(two.ws, { type: 'matched', game: a.game, code, token: tokens[1] });
        return;
      }
    }

    override async alarm() {
      await this.match();
    }

    override async webSocketClose(ws: WebSocket) {
      const g = ws.deserializeAttachment() as Guest | null;
      ws.serializeAttachment(null);
      if (g?.user) this.showOnline(new Set(g.friends), ws);
    }

    override async webSocketError(ws: WebSocket) {
      await this.webSocketClose(ws);
    }

    /** Called when friendships changed, so the people concerned see it at once. */
    async refresh(users: string[]) {
      const changed = new Set(users);
      for (const [ws, g] of this.guests()) {
        if (!g.user || !changed.has(g.user.id)) continue;
        ws.serializeAttachment({ ...g, friends: await friendsOf(this.env, g.user.id) } satisfies Guest);
        this.say(ws, { type: 'friends' });
      }
      this.showOnline(changed);
    }

    openRooms(): OpenRoom[] {
      return this.ctx.storage.kv.get<OpenRoom[]>('open') ?? [];
    }
    async list(room: OpenRoom) {
      this.ctx.storage.kv.put('open', [...this.openRooms().filter((r) => r.code !== room.code), room].slice(-LISTED));
    }
    async unlist(code: string) {
      const rooms = this.openRooms();
      if (rooms.some((r) => r.code === code)) this.ctx.storage.kv.put('open', rooms.filter((r) => r.code !== code));
    }
    /** Rooms of one game that wait for a second player. */
    async rooms(game: string): Promise<OpenRoom[]> {
      return this.openRooms().filter((r) => r.game === game).reverse();
    }
  };
}
