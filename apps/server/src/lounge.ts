import { DurableObject } from 'cloudflare:workers';
import { MATCHED, pairUp, readNickname, tableFor, type LoungeIn, type LoungeOut, type OpenRoom, type Person, type Player, type SeekMode, type Seeker } from '@go-sensei/board';
import { CLOSE_DENIED, CLOSE_TOO_FAST } from '@go-sensei/online';
import { RATED, friendsOf, memberOf, ratingOf, type ApiEnv } from './accounts/api.ts';
import { skillOf } from './accounts/sittings.ts';
import type { Refused, RoomStub } from './board-room.ts';
import type { CardStub, TablePlan } from './card-room.ts';
import { MAX_MESSAGES, WINDOW, newCode, newToken } from './shared.ts';

export interface LoungeEnv extends ApiEnv {
  roomOf(game: string, code: string): RoomStub | null;
  /** The tables of a card game, or null if the game has none. */
  tablesOf(game: string): { room(code: string): CardStub; usual: TablePlan<unknown> } | null;
  /** Counts a new room, or says why there can be none now. */
  takeRoom(game: string): Promise<Refused | null>;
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
  const { type, name, member, game, mode, friend, code } = v;
  if (type === 'hello') {
    if ((member !== undefined && typeof member !== 'string') || (name !== undefined && readNickname(name) === null)) return null;
    return { type, ...(name !== undefined && { name: name as string }), ...(member !== undefined && { member }) };
  }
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
export function lounge<E extends ApiEnv>(links: (env: E) => Pick<LoungeEnv, 'roomOf' | 'tablesOf' | 'takeRoom'>) {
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
      const online = new Set(all.flatMap(([, g]) => (g.user?.id ? [g.user.id] : [])));
      for (const [ws, g] of all) if (g.user?.id && users.has(g.user.id)) this.say(ws, { type: 'online', friends: g.friends.filter((f) => online.has(f)) });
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
        const token = this.env.MEMBERS === 'on' ? m.member : undefined;
        const member = token ? await memberOf(token, this.env) : null;
        if (token && !member) return this.say(ws, { type: 'refused', reason: 'sign-in' });
        const friends = member ? await friendsOf(this.env, member.id) : [];
        ws.serializeAttachment({ id: guest?.id ?? newCode(), user: member ? { id: member.id, name: member.name, rating: null } : m.name ? { id: null, name: m.name, rating: null } : null, friends, seek: null } satisfies Guest);
        if (member) this.showOnline(new Set([member.id, ...friends]));
        return;
      }
      if (!guest) return ws.close(CLOSE_DENIED);
      if (m.type === 'cancel') return ws.serializeAttachment({ ...guest, seek: null } satisfies Guest);
      if (m.type === 'invite') {
        if (!guest.user?.id || !guest.friends.includes(m.friend)) return this.say(ws, { type: 'refused', reason: 'sign-in' });
        const there = this.guests().filter(([, g]) => g.user?.id === m.friend);
        if (there.length === 0) return this.say(ws, { type: 'refused', reason: 'offline' });
        for (const [other] of there) this.say(other, { type: 'invited', from: guest.user, game: m.game, code: m.code });
        return;
      }
      const { roomOf, tablesOf } = links(this.env);
      const cards = tablesOf(m.game) !== null;
      if (!cards && !roomOf(m.game, 'A'.repeat(10))) return ws.close(CLOSE_DENIED);
      if (m.mode === 'ranked' && (!guest.user?.id || !RATED.has(m.game))) return this.say(ws, { type: 'refused', reason: 'sign-in' });
      const skill = !guest.user?.id ? null : cards ? await skillOf(this.env.DB, guest.user.id, m.game) : await ratingOf(this.env, guest.user.id, m.game);
      const mode = (cards || !guest.user?.id) && skill === null ? 'random' : m.mode;
      const rating = skill ?? 1200;
      // A member waits on one device at a time.
      if (guest.user?.id) for (const [other, g] of this.guests()) if (other !== ws && g.user?.id === guest.user.id && g.seek) other.serializeAttachment({ ...g, seek: null } satisfies Guest);
      ws.serializeAttachment({ ...guest, seek: { game: m.game, mode, rating, since: Date.now() } } satisfies Guest);
      this.say(ws, { type: 'seeking', game: m.game, mode });
      await this.match();
    }

    async match() {
      const now = Date.now();
      const waiting = new Map(this.guests().flatMap(([ws, g]) => (g.seek ? [[g.id, { ws, g }] as const] : [])));
      const seekers: Seeker[] = [...waiting].map(([id, { g }]) => ({ id, user: g.user?.id ?? null, ...g.seek! }));
      const seated = await this.seat(seekers, waiting, now);
      const pairs = pairUp(seekers.filter((s) => !seated.has(s.id)), now);
      // Taken out of the queue before anything waits, so nobody is paired twice.
      for (const s of pairs.flat()) {
        const { ws, g } = waiting.get(s.id)!;
        ws.serializeAttachment({ ...g, seek: null } satisfies Guest);
      }
      if (seekers.length > seated.size + pairs.length * 2) await this.ctx.storage.setAlarm(now + AGAIN);
      for (const [a, b] of pairs) await this.start(waiting.get(a.id)!, waiting.get(b.id)!, a, b);
    }

    /** Sends people who look for a card game to an open table with a free chair. Returns who was seated. */
    async seat(seekers: readonly Seeker[], waiting: ReadonlyMap<string, { ws: WebSocket; g: Guest }>, now: number) {
      const seated = new Set<string>();
      for (const s of [...seekers].sort((a, b) => a.since - b.since)) {
        const tables = links(this.env).tablesOf(s.game);
        const table = tables && tableFor(s, this.openRooms(), now);
        if (!table) continue;
        const { ws, g } = waiting.get(s.id)!;
        // Taken out of the queue before the table answers.
        ws.serializeAttachment({ ...g, seek: null } satisfies Guest);
        const token = newToken();
        if ((await tables.room(table.code).join(token, g.user)) === 'ok') {
          this.say(ws, { type: 'matched', game: s.game, code: table.code, token });
          seated.add(s.id);
        } else {
          await this.unlist(table.code);
          ws.serializeAttachment(g);
        }
      }
      return seated;
    }

    async start(one: { ws: WebSocket; g: Guest }, two: { ws: WebSocket; g: Guest }, a: Seeker, b: Seeker) {
      const { roomOf, tablesOf, takeRoom } = links(this.env);
      const cards = tablesOf(a.game);
      const say = (m: LoungeOut) => [one.ws, two.ws].forEach((ws) => this.say(ws, m));
      const refused = await takeRoom(a.game);
      if (refused) return say({ type: 'refused', reason: refused });
      const ranked = a.mode === 'ranked';
      const person = (g: Guest, s: Seeker): Person | null => g.user && { ...g.user, rating: g.user.id && RATED.has(a.game) ? s.rating : null };
      const tokens: [string, string] = [newToken(), newToken()];
      const first = (crypto.getRandomValues(new Uint8Array(1))[0]! % 2) as Player;
      for (;;) {
        const code = newCode();
        if (cards) {
          if (!(await cards.room(code).create(code, cards.usual, tokens[0], one.g.user))) continue;
          await cards.room(code).join(tokens[1], two.g.user);
        } else if (!(await roomOf(a.game, code)!.createMatch(code, MATCHED[ranked ? 'ranked' : 'casual'], first, tokens, [person(one.g, a), person(two.g, b)]))) continue;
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
      if (g?.user?.id) this.showOnline(new Set(g.friends), ws);
    }

    override async webSocketError(ws: WebSocket) {
      await this.webSocketClose(ws);
    }

    /** Called when friendships changed, so the people concerned see it at once. */
    async refresh(users: string[]) {
      const changed = new Set(users);
      for (const [ws, g] of this.guests()) {
        if (!g.user?.id || !changed.has(g.user.id)) continue;
        ws.serializeAttachment({ ...g, friends: await friendsOf(this.env, g.user.id) } satisfies Guest);
        this.say(ws, { type: 'friends' });
      }
      this.showOnline(changed);
    }

    /** How many people are connected and how many rooms wait for someone. */
    async counts() {
      return { guests: this.guests().length, open: this.openRooms().length };
    }

    openRooms(): OpenRoom[] {
      return this.ctx.storage.kv.get<OpenRoom[]>('open') ?? [];
    }
    async list(room: OpenRoom) {
      this.ctx.storage.kv.put('open', [...this.openRooms().filter((r) => r.code !== room.code), room].slice(-LISTED));
      if (this.guests().some(([, g]) => g.seek?.game === room.game)) await this.ctx.storage.setAlarm(Date.now() + 100); // Someone may be looking for this table.
    }
    async unlist(code: string) {
      const rooms = this.openRooms();
      if (rooms.some((r) => r.code === code)) this.ctx.storage.kv.put('open', rooms.filter((r) => r.code !== code));
    }
    /** Rooms of one game that wait for a second player. */
    async rooms(game: string): Promise<OpenRoom[]> {
      return this.openRooms().filter((r) => r.game === game).reverse().map(({ skill: _, ...r }) => r);
    }
  };
}
