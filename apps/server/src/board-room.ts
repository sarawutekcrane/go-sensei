import { DurableObject } from 'cloudflare:workers';
import { matchedRoom, newRoom, readNickname, rival, roomRules, sideOf, type BoardGame, type OpenRoom, type Person, type Player, type Room, type RoomSettings, type RoomView, type ServerMessage } from '@go-sensei/board';
import { CLOSE_DENIED, CLOSE_GONE, CLOSE_TOO_FAST, CODE, TOKEN } from '@go-sensei/online';
import type { Problems, Usage } from './accounts/admin.ts';
import { recordMatch, type FinishedMatch } from './accounts/results.ts';
import { DAY, MAX_MESSAGES, MAX_SOCKETS, WINDOW, newCode, readBody, sha256 } from './shared.ts';

interface Stored<M> {
  code: string;
  room: Room<M>;
  /** SHA-256 of each player's secret. The secret itself is never stored or logged. */
  seats: [string | null, string | null];
  /** Who sits there, if they gave a name. */
  people?: [Person | null, Person | null];
  /** Listed for anyone to join until the second seat is taken. */
  open?: boolean;
  /** A result that the members' database has not confirmed yet. */
  unsent?: FinishedMatch;
  /** Rating changes of the last ranked game, by player. */
  changes?: [number, number] | null;
  updatedAt: number;
}

/** The parts of the server a room reports to. */
export interface RoomEnv {
  DB: D1Database;
  BUDGET: DurableObjectNamespace<Budget>;
  LOUNGE: DurableObjectNamespace<LoungeStub>;
}
/** The list of open rooms, kept by the lounge. */
export interface LoungeStub extends Rpc.DurableObjectBranded { list(room: OpenRoom): Promise<void>; unlist(code: string): Promise<void> }

/** Waits this long before trying the database again. */
const RETRY = 60_000;

/** An invitation nobody accepts is deleted after a day, any other room 30 days after its last change. */
const lifetime = (s: Stored<unknown>) => (s.seats[1] ? 30 * DAY : DAY);

/** What the routes need from a room, whatever its game. */
export interface RoomStub {
  create(code: string, settings: RoomSettings, first: Player, token: string, person: Person | null, open: boolean): Promise<boolean>;
  /** Seats two players the matchmaker brought together. */
  createMatch(code: string, settings: RoomSettings, first: Player, tokens: [string, string], people: [Person | null, Person | null]): Promise<boolean>;
  join(token: string, person: Person | null): Promise<'ok' | 'missing' | 'full'>;
  fetch(request: Request): Promise<Response>;
}

/**
 * The room of a two-player board game. Every game gets its own class, and so its own storage; Go keeps its older room.
 * Cloudflare runs exactly one instance per room, so commands are handled strictly one after another.
 */
export function boardRoom<S, M>(name: string, game: BoardGame<S, M>) {
  const rules = roomRules(game);
  return class extends DurableObject<RoomEnv> {
    stored: Stored<M> | undefined;
    traffic = new WeakMap<WebSocket, { from: number; count: number }>();

    constructor(ctx: DurableObjectState, env: RoomEnv) {
      super(ctx, env);
      this.stored = ctx.storage.kv.get<Stored<M>>('room');
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }

    save(next: Stored<M>) {
      this.stored = { ...next, updatedAt: Date.now() };
      this.ctx.storage.kv.put('room', this.stored);
      if (next.room.clock || next.unsent) this.arm(this.stored); // Otherwise the alarm only deletes old rooms, and may fire early.
    }

    /** Wakes the room when a player runs out of time, even if both are away, or when the room has expired. */
    arm(s: Stored<M>) {
      void this.ctx.storage.setAlarm(Math.min(s.updatedAt + lifetime(s), rules.deadline(s.room) ?? Infinity, s.unsent ? Date.now() + RETRY : Infinity));
    }

    /** Returns false if the code is already in use. */
    async create(code: string, settings: RoomSettings, first: Player, token: string, person: Person | null, open: boolean): Promise<boolean> {
      const seat = await sha256(token);
      if (this.stored) return false;
      this.save({ code, room: newRoom(settings, first), seats: [seat, null], people: [person, null], open, updatedAt: 0 });
      await this.ctx.storage.setAlarm(Date.now() + DAY);
      return true;
    }

    async createMatch(code: string, settings: RoomSettings, first: Player, tokens: [string, string], people: [Person | null, Person | null]): Promise<boolean> {
      const seats = [await sha256(tokens[0]), await sha256(tokens[1])] as [string, string];
      if (this.stored) return false;
      this.save({ code, room: matchedRoom(settings, first, Date.now()), seats, people, updatedAt: 0 });
      return true;
    }

    /** Takes the free seat. Repeating it with the same secret keeps the same seat, so a lost reply is harmless. */
    async join(token: string, person: Person | null): Promise<'ok' | 'missing' | 'full'> {
      const seat = await sha256(token);
      const s = this.stored;
      if (!s) return 'missing';
      if (this.playerOf(seat) !== null) return 'ok';
      if (s.seats[1]) return 'full';
      // Two devices of one member play a friendly game that counts for nobody.
      const guest = person?.id && person.id === s.people?.[0]?.id ? { ...person, id: null } : person;
      this.save({ ...s, seats: [s.seats[0], seat], people: [s.people?.[0] ?? null, guest], open: false, room: { ...s.room, startedAt: Date.now() } });
      if (s.open) await this.lounge().unlist(s.code);
      this.broadcast();
      return 'ok';
    }

    playerOf(hash: string): Player | null {
      const seats = this.stored?.seats;
      return seats?.[0] === hash ? 0 : seats?.[1] === hash ? 1 : null;
    }

    override async fetch(): Promise<Response> {
      if (!this.stored) return new Response(null, { status: 404 });
      const sockets = this.ctx.getWebSockets();
      if (sockets.length >= MAX_SOCKETS) {
        for (const ws of sockets) if (ws.deserializeAttachment() === null) ws.close(CLOSE_DENIED);
        return new Response(null, { status: 503 });
      }
      const { 0: client, 1: server } = new WebSocketPair();
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    override async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
      const now = Date.now();
      const seen = this.traffic.get(ws);
      const traffic = seen && now - seen.from < WINDOW ? seen : { from: now, count: 0 };
      this.traffic.set(ws, traffic);
      if (++traffic.count > MAX_MESSAGES) return ws.close(CLOSE_TOO_FAST);
      if (!this.stored) return ws.close(CLOSE_GONE);

      const message = rules.readMessage(data);
      if (!message) return ws.close(CLOSE_DENIED);
      if (message.type === 'hello') {
        const player = TOKEN.test(message.token) ? this.playerOf(await sha256(message.token)) : null;
        if (player === null) return ws.close(CLOSE_DENIED);
        ws.serializeAttachment(player);
        this.setAway(player, null);
        this.broadcast();
        return;
      }
      const player = ws.deserializeAttachment() as Player | null;
      if (player === null) return ws.close(CLOSE_DENIED);
      const { seats, room } = this.stored;
      const { id, version, command } = message;
      if (!seats[1]) return this.send(ws, { type: 'refused', id, reason: 'waiting' });
      const out = rules.handle(room, player, id, version, command, Date.now());
      if (out.room !== room) {
        this.change(this.stored, out.room);
        this.broadcast();
      } else this.send(ws, { type: 'room', room: this.view(player) }); // The sender may have missed a change.
      this.send(ws, out.refused ? { type: 'refused', id, reason: out.refused } : { type: 'done', id });
    }

    override async webSocketClose(ws: WebSocket) {
      const player = ws.deserializeAttachment() as Player | null;
      ws.serializeAttachment(null);
      if (player === null || !this.stored) return;
      if (!this.present(player, ws)) this.setAway(player, Date.now());
      this.broadcast(ws);
    }

    override async webSocketError(ws: WebSocket) {
      await this.webSocketClose(ws);
    }

    /** Remembers when a player left. It is stored, because an idle room is unloaded from memory. */
    setAway(player: Player, at: number | null) {
      const s = this.stored!;
      if (s.room.away[player] === at && !(s.open && at === null)) return;
      const away: [number | null, number | null] = [...s.room.away];
      away[player] = at;
      this.save({ ...s, room: { ...s.room, away } });
      // An open room is listed only while its host is there.
      if (s.open) this.ctx.waitUntil(at === null ? this.lounge().list({ game: name, code: s.code, settings: s.room.settings, host: s.people?.[0]?.name ?? null, at: Date.now() }) : this.lounge().unlist(s.code));
    }

    override async alarm() {
      const s = this.stored;
      if (s) {
        const room = rules.expire(s.room, Date.now());
        if (room !== s.room) {
          this.change(s, room);
          return this.broadcast();
        }
        if (s.unsent) {
          await this.report();
          return this.arm(this.stored!);
        }
        if (s.updatedAt + lifetime(s) > Date.now()) return this.arm(s);
      }
      this.stored = undefined;
      for (const ws of this.ctx.getWebSockets()) ws.close(CLOSE_GONE);
      await this.ctx.storage.deleteAll();
    }

    /** Saves the next state of the room, and reports a result once when the game has just ended. */
    change(s: Stored<M>, room: Room<M>) {
      const ended = room.result && !(s.room.result && s.room.match === room.match);
      if (!ended || !s.people?.some((p) => p?.id)) return this.save({ ...s, room, changes: room.result ? s.changes : null });
      const side = (n: 0 | 1) => s.people![sideOf(room, 0) === n ? 0 : 1]?.id ?? null;
      const at = room.endedAt ?? Date.now();
      this.save({
        ...s, room, changes: null,
        unsent: { id: `${s.code}-${room.match}`, game: name, kind: room.settings.ranked ? 'ranked' : 'casual', players: [side(0), side(1)], result: room.result!, seconds: Math.round((at - (room.startedAt ?? at)) / 1000), ended: at },
      });
      this.ctx.waitUntil(this.report());
    }

    /** Hands the result to the members' database. The alarm tries again if it fails, and a repeat changes nothing. */
    async report() {
      const m = this.stored?.unsent;
      if (!m) return;
      try {
        const bySide = await recordMatch(this.env.DB, m);
        const s = this.stored!;
        if (s.unsent?.id !== m.id) return;
        const first = sideOf(s.room, 0);
        this.save({ ...s, unsent: undefined, changes: bySide && [bySide[first], bySide[first === 0 ? 1 : 0]] });
        if (bySide) this.broadcast();
      } catch (e) {
        console.error('A result could not be stored yet', e instanceof Error ? e.message : '');
        this.ctx.waitUntil(this.env.BUDGET.getByName('rooms').note('results-late').then(() => undefined, () => undefined));
        await this.ctx.storage.setAlarm(Date.now() + RETRY);
      }
    }

    lounge() {
      return this.env.LOUNGE.getByName('main');
    }

    present(player: Player, leaving?: WebSocket) {
      return this.ctx.getWebSockets().some((w) => w !== leaving && w.readyState === WebSocket.OPEN && w.deserializeAttachment() === player);
    }

    view(player: Player, leaving?: WebSocket): RoomView<M> {
      const { room, code, seats, people, changes } = this.stored!;
      return { ...rules.view(room, player, code, !!seats[1], this.present(rival(player), leaving), Date.now()), me: people?.[player]?.name ?? null, rival: people?.[rival(player)] ?? null, change: changes?.[player] ?? null };
    }

    broadcast(leaving?: WebSocket) {
      for (const ws of this.ctx.getWebSockets()) {
        const player = ws.deserializeAttachment() as Player | null;
        if (player !== null && ws !== leaving) this.send(ws, { type: 'room', room: this.view(player, leaving) });
      }
    }

    send(ws: WebSocket, message: ServerMessage<M>) {
      try {
        ws.send(JSON.stringify(message));
      } catch { /* Already closing; the player gets the room again on reconnect. */ }
    }
  };
}

/** Counts the rooms made today for all new games, so they cannot use up the free plan that Go's rooms share. */
export class Budget extends DurableObject<object> {
  take(limit: number): boolean {
    const day = Math.floor(Date.now() / DAY); // The free plan's own day, which starts at 00:00 UTC.
    const last = this.ctx.storage.kv.get<{ day: number; used: number }>('rooms');
    const used = last?.day === day ? last.used : 0;
    if (used >= limit) return false;
    this.ctx.storage.kv.put('rooms', { day, used: used + 1 });
    return true;
  }

  /** Counts the steps that card tables may still make today. */
  takeSteps(count: number, limit: number): boolean {
    const day = Math.floor(Date.now() / DAY);
    const last = this.ctx.storage.kv.get<{ day: number; used: number }>('steps');
    const used = last?.day === day ? last.used : 0;
    if (used + count > limit) {
      this.note('steps-full');
      return false;
    }
    this.ctx.storage.kv.put('steps', { day, used: used + count });
    return true;
  }

  /** Rooms and steps used today. */
  usage(): Usage {
    const day = Math.floor(Date.now() / DAY);
    const today = (key: string) => {
      const last = this.ctx.storage.kv.get<{ day: number; used: number }>(key);
      return last?.day === day ? last.used : 0;
    };
    return { rooms: today('rooms'), steps: today('steps') };
  }

  /** Counts a problem by its kind, without any details. Two weeks are kept, and at most 100 of a kind are counted a day. */
  note(kind: string) {
    const all = this.problems();
    const day = new Date().toISOString().slice(0, 10);
    const count = all[day]?.[kind] ?? 0;
    if (count >= 100) return;
    const days = Object.entries({ ...all, [day]: { ...all[day], [kind]: count + 1 } }).sort(([a], [b]) => a.localeCompare(b)).slice(-14);
    this.ctx.storage.kv.put('problems', Object.fromEntries(days));
  }
  problems(): Problems {
    return this.ctx.storage.kv.get<Problems>('problems') ?? {};
  }
}

/** `full-bots`: computer players make no moves on the server while the day's budget is nearly used up. `paused`: by the owner. */
export type Refused = 'full-today' | 'full-bots' | 'paused';
export const REFUSED: Record<Refused, number> = { 'full-today': 503, 'full-bots': 507, paused: 423 };

export interface RoomRoute {
  /** The room with this code. */
  room(code: string): Pick<RoomStub, 'join' | 'fetch'>;
  /** Checks a request for a new room. The function it returns makes the room, or gives false if the code is in use. */
  plan(body: Record<string, unknown>, token: string): ((code: string, person: Person | null) => Promise<boolean>) | null;
  createLimit: RateLimit;
  joinLimit: RateLimit;
  /** Why no new room can be made now, or null. */
  refusal(body: Record<string, unknown>): Promise<Refused | null>;
  /** Who sends this request: a member, someone with a nickname, or null. */
  person(name: unknown): Promise<Person | null>;
}

/** A nickname that was sent but breaks the rules. The app never sends one. */
export const badName = (name: unknown) => name !== undefined && readNickname(name) === null;

/** Handles /<game>/rooms, /<game>/rooms/<code>/join and /<game>/rooms/<code>/ws. */
export async function roomRoute(request: Request, address: string, path: readonly string[], route: RoomRoute): Promise<Response> {
  const [rooms, code, action, extra] = path;
  if (rooms !== 'rooms' || extra !== undefined) return new Response(null, { status: 404 });
  const allowed = await (code === undefined ? route.createLimit : route.joinLimit).limit({ key: address });
  if (!allowed.success) return Response.json({ error: 'too-many' }, { status: 429 });
  if (code === undefined) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const body = (await readBody(request)) ?? {};
    const { token, name } = body;
    const create = typeof token === 'string' && TOKEN.test(token) && !badName(name) ? route.plan(body, token) : null;
    if (!create) return Response.json({ error: 'invalid' }, { status: 400 });
    const refused = await route.refusal(body);
    if (refused) return Response.json({ error: refused }, { status: REFUSED[refused] });
    const person = await route.person(name);
    for (;;) {
      const fresh = newCode();
      if (await create(fresh, person)) return Response.json({ code: fresh }, { status: 201 });
    }
  }
  if (!CODE.test(code)) return Response.json({ error: 'missing' }, { status: 404 });
  const room = route.room(code);
  if (action === 'join' && request.method === 'POST') {
    const { token, name } = (await readBody(request)) ?? {};
    if (typeof token !== 'string' || !TOKEN.test(token) || badName(name)) return Response.json({ error: 'invalid' }, { status: 400 });
    const joined = await room.join(token, await route.person(name));
    return joined === 'ok' ? Response.json({ code }) : Response.json({ error: joined }, { status: joined === 'full' ? 409 : 404 });
  }
  if (action === 'ws' && request.headers.get('Upgrade') === 'websocket') return room.fetch(request);
  return new Response(null, { status: 404 });
}
