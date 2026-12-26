import { DurableObject } from 'cloudflare:workers';
import { newRoom, rival, roomRules, type BoardGame, type Player, type Room, type RoomSettings, type ServerMessage } from '@go-sensei/board';
import { CLOSE_DENIED, CLOSE_GONE, CLOSE_TOO_FAST, CODE, TOKEN } from '@go-sensei/online';
import { DAY, MAX_MESSAGES, MAX_SOCKETS, WINDOW, newCode, readBody, sha256 } from './shared.ts';

interface Stored<M> {
  code: string;
  room: Room<M>;
  /** SHA-256 of each player's secret. The secret itself is never stored or logged. */
  seats: [string | null, string | null];
  updatedAt: number;
}

/** An invitation nobody accepts is deleted after a day, any other room 30 days after its last change. */
const lifetime = (s: Stored<unknown>) => (s.seats[1] ? 30 * DAY : DAY);

/** What the routes need from a room, whatever its game. */
export interface RoomStub {
  create(code: string, settings: RoomSettings, first: Player, token: string): Promise<boolean>;
  join(token: string): Promise<'ok' | 'missing' | 'full'>;
  fetch(request: Request): Promise<Response>;
}

/**
 * The room of a two-player board game. Every game gets its own class, and so its own storage; Go keeps its older room.
 * Cloudflare runs exactly one instance per room, so commands are handled strictly one after another.
 */
export function boardRoom<S, M>(game: BoardGame<S, M>) {
  const rules = roomRules(game);
  return class extends DurableObject<object> {
    stored: Stored<M> | undefined;
    traffic = new WeakMap<WebSocket, { from: number; count: number }>();

    constructor(ctx: DurableObjectState, env: object) {
      super(ctx, env);
      this.stored = ctx.storage.kv.get<Stored<M>>('room');
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }

    save(next: Stored<M>) {
      this.stored = { ...next, updatedAt: Date.now() };
      this.ctx.storage.kv.put('room', this.stored);
      if (next.room.clock) this.arm(this.stored); // Otherwise the alarm only deletes old rooms, and may fire early.
    }

    /** Wakes the room when a player runs out of time, even if both are away, or when the room has expired. */
    arm(s: Stored<M>) {
      void this.ctx.storage.setAlarm(Math.min(s.updatedAt + lifetime(s), rules.deadline(s.room) ?? Infinity));
    }

    /** Returns false if the code is already in use. */
    async create(code: string, settings: RoomSettings, first: Player, token: string): Promise<boolean> {
      const seat = await sha256(token);
      if (this.stored) return false;
      this.save({ code, room: newRoom(settings, first), seats: [seat, null], updatedAt: 0 });
      await this.ctx.storage.setAlarm(Date.now() + DAY);
      return true;
    }

    /** Takes the free seat. Repeating it with the same secret keeps the same seat, so a lost reply is harmless. */
    async join(token: string): Promise<'ok' | 'missing' | 'full'> {
      const seat = await sha256(token);
      const s = this.stored;
      if (!s) return 'missing';
      if (this.playerOf(seat) !== null) return 'ok';
      if (s.seats[1]) return 'full';
      this.save({ ...s, seats: [s.seats[0], seat], room: { ...s.room, startedAt: Date.now() } });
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
        this.save({ ...this.stored, room: out.room });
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
      if (s.room.away[player] === at) return;
      const away: [number | null, number | null] = [...s.room.away];
      away[player] = at;
      this.save({ ...s, room: { ...s.room, away } });
    }

    override async alarm() {
      const s = this.stored;
      if (s) {
        const room = rules.expire(s.room, Date.now());
        if (room !== s.room) {
          this.save({ ...s, room });
          return this.broadcast();
        }
        if (s.updatedAt + lifetime(s) > Date.now()) return this.arm(s);
      }
      this.stored = undefined;
      for (const ws of this.ctx.getWebSockets()) ws.close(CLOSE_GONE);
      await this.ctx.storage.deleteAll();
    }

    present(player: Player, leaving?: WebSocket) {
      return this.ctx.getWebSockets().some((w) => w !== leaving && w.readyState === WebSocket.OPEN && w.deserializeAttachment() === player);
    }

    view(player: Player, leaving?: WebSocket) {
      const { room, code, seats } = this.stored!;
      return rules.view(room, player, code, !!seats[1], this.present(rival(player), leaving), Date.now());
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
}

export interface BoardRoute {
  /** The room with this code. */
  room(code: string): RoomStub;
  readSettings(value: unknown): RoomSettings | null;
  createLimit: RateLimit;
  joinLimit: RateLimit;
  /** False once today's rooms are used up. */
  budget(): Promise<boolean>;
}

/** Handles /<game>/rooms, /<game>/rooms/<code>/join and /<game>/rooms/<code>/ws. */
export async function boardRoute(request: Request, address: string, path: readonly string[], route: BoardRoute): Promise<Response> {
  const [rooms, code, action, extra] = path;
  if (rooms !== 'rooms' || extra !== undefined) return new Response(null, { status: 404 });
  const allowed = await (code === undefined ? route.createLimit : route.joinLimit).limit({ key: address });
  if (!allowed.success) return Response.json({ error: 'too-many' }, { status: 429 });
  if (code === undefined) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const { settings, first, token } = (await readBody(request)) ?? {};
    const checked = route.readSettings(settings);
    if (!checked || typeof token !== 'string' || !TOKEN.test(token) || (first !== 0 && first !== 1)) return Response.json({ error: 'invalid' }, { status: 400 });
    if (!(await route.budget())) return Response.json({ error: 'full-today' }, { status: 503 });
    for (;;) {
      const fresh = newCode();
      if (await route.room(fresh).create(fresh, checked, first, token)) return Response.json({ code: fresh }, { status: 201 });
    }
  }
  if (!CODE.test(code)) return Response.json({ error: 'missing' }, { status: 404 });
  const room = route.room(code);
  if (action === 'join' && request.method === 'POST') {
    const token = (await readBody(request))?.token;
    if (typeof token !== 'string' || !TOKEN.test(token)) return Response.json({ error: 'invalid' }, { status: 400 });
    const joined = await room.join(token);
    return joined === 'ok' ? Response.json({ code }) : Response.json({ error: joined }, { status: joined === 'full' ? 409 : 404 });
  }
  if (action === 'ws' && request.headers.get('Upgrade') === 'websocket') return room.fetch(request);
  return new Response(null, { status: 404 });
}
