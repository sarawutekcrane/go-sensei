import { DurableObject } from 'cloudflare:workers';
import {
  CLOSE_DENIED, CLOSE_GONE, CLOSE_TOO_FAST, CODE, TOKEN, clockView, deadline, expire, handle, newRoom, parseConfig, parseMessage,
  type Room, type RoomView, type ServerMessage,
} from '@go-sensei/online';
import { readSettings } from '@go-sensei/board';
import type { CardGame } from '@go-sensei/cards';
import { checkers } from '@go-sensei/checkers';
import { chess } from '@go-sensei/chess';
import { dummy } from '@go-sensei/dummy';
import { makruk } from '@go-sensei/makruk';
import { othello } from '@go-sensei/othello';
import { poker } from '@go-sensei/poker';
import type { Color, GameConfig } from '@go-sensei/rules';
import { accountRoute, memberOf, type ApiEnv } from './accounts/api.ts';
import { cleanUp } from './accounts/results.ts';
import { Budget, boardRoom, roomRoute, type RoomRoute, type RoomStub } from './board-room.ts';
import { cardRoom, readPlan, type CardStub } from './card-room.ts';
import { lounge } from './lounge.ts';
import { DAY, MAX_MESSAGES, MAX_SOCKETS, WINDOW, newCode, readBody, sha256 } from './shared.ts';

export { Budget };
export class CheckersRoom extends boardRoom('checkers', checkers) {}
export class ChessRoom extends boardRoom('chess', chess) {}
export class DummyRoom extends cardRoom('dummy', dummy) {}
export class MakrukRoom extends boardRoom('makruk', makruk) {}
export class OthelloRoom extends boardRoom('othello', othello) {}
export class PokerRoom extends cardRoom('poker', poker) {}

/** The rooms of a game other than Go, by the game's name in addresses. */
const roomsOf = (env: Env, game: string) => (game === 'othello' ? env.OTHELLO_ROOMS : game === 'checkers' ? env.CHECKERS_ROOMS : game === 'makruk' ? env.MAKRUK_ROOMS : game === 'chess' ? env.CHESS_ROOMS : null);
const tablesOf = (env: Env, name: string) => (name === 'poker' ? cardTables(poker, env.POKER_ROOMS) : name === 'dummy' ? cardTables(dummy, env.DUMMY_ROOMS) : null);
const takeRoom = (env: Env) => env.BUDGET.getByName('rooms').take(env.ROOM_BUDGET);
export class Lounge extends lounge<Env>((env) => ({
  roomOf: (game, code) => (roomsOf(env, game)?.getByName(code) as unknown as RoomStub | undefined) ?? null,
  takeRoom: () => takeRoom(env),
})) {}

interface Env extends ApiEnv {
  ROOMS: DurableObjectNamespace<GameRoom>;
  CREATE_LIMIT: RateLimit;
  JOIN_LIMIT: RateLimit;
  ALLOWED_ORIGINS: string;
  CHECKERS_ROOMS: DurableObjectNamespace<CheckersRoom>;
  CHESS_ROOMS: DurableObjectNamespace<ChessRoom>;
  MAKRUK_ROOMS: DurableObjectNamespace<MakrukRoom>;
  OTHELLO_ROOMS: DurableObjectNamespace<OthelloRoom>;
  DUMMY_ROOMS: DurableObjectNamespace<DummyRoom>;
  POKER_ROOMS: DurableObjectNamespace<PokerRoom>;
  LOUNGE: DurableObjectNamespace<Lounge>;
  API_LIMIT: RateLimit;
  BUDGET: DurableObjectNamespace<Budget>;
  /** Most rooms per day for all games other than Go. */
  ROOM_BUDGET: number;
  /** Most steps per day at all card tables. */
  STEP_BUDGET: number;
}

interface Stored {
  code: string;
  room: Room;
  /** SHA-256 of each player's secret. The secret itself is never stored or logged. */
  seats: { B: string | null; W: string | null };
  updatedAt: number;
}

/** An invitation nobody accepts is deleted after a day, any other room 30 days after its last change. */
const lifetime = (s: Stored) => (s.seats.B && s.seats.W ? 30 * DAY : DAY);

/** One game. Cloudflare runs exactly one instance per room, so commands are handled strictly one after another. */
export class GameRoom extends DurableObject<Env> {
  private stored: Stored | undefined;
  private traffic = new WeakMap<WebSocket, { from: number; count: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.stored = ctx.storage.kv.get<Stored>('room');
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private save(next: Stored) {
    this.stored = { ...next, updatedAt: Date.now() };
    this.ctx.storage.kv.put('room', this.stored);
    if (next.room.clock) this.arm(this.stored); // Otherwise the alarm only deletes old rooms, and may fire early.
  }

  /** Wakes the room when a player runs out of time, even if both are away, or when the room has expired. */
  private arm(s: Stored) {
    void this.ctx.storage.setAlarm(Math.min(s.updatedAt + lifetime(s), deadline(s.room) ?? Infinity));
  }

  /** Returns false if the code is already in use. */
  async create(code: string, config: GameConfig, color: Color, token: string): Promise<boolean> {
    const seat = await sha256(token);
    if (this.stored) return false;
    this.save({ code, room: newRoom(config), seats: { B: null, W: null, [color]: seat }, updatedAt: 0 });
    await this.ctx.storage.setAlarm(Date.now() + DAY);
    return true;
  }

  /** Takes the free seat. Repeating it with the same secret gives the same seat, so a lost reply is harmless. */
  async join(token: string): Promise<{ color: Color } | 'missing' | 'full'> {
    const seat = await sha256(token);
    const s = this.stored;
    if (!s) return 'missing';
    const mine = this.seatOf(seat);
    if (mine) return { color: mine };
    const color = !s.seats.B ? 'B' : !s.seats.W ? 'W' : null;
    if (!color) return 'full';
    this.save({ ...s, seats: { ...s.seats, [color]: seat } });
    this.broadcast();
    return { color };
  }

  private seatOf(hash: string): Color | null {
    const seats = this.stored?.seats;
    return seats?.B === hash ? 'B' : seats?.W === hash ? 'W' : null;
  }

  override async fetch(): Promise<Response> {
    if (!this.stored) return new Response(null, { status: 404 });
    const sockets = this.ctx.getWebSockets();
    if (sockets.length >= MAX_SOCKETS) {
      for (const ws of sockets) if (!ws.deserializeAttachment()) ws.close(CLOSE_DENIED);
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

    const message = parseMessage(data);
    if (!message) return ws.close(CLOSE_DENIED);
    if (message.type === 'hello') {
      const color = this.seatOf(await sha256(message.token));
      if (!color) return ws.close(CLOSE_DENIED);
      ws.serializeAttachment(color);
      this.broadcast();
      return;
    }
    const color = ws.deserializeAttachment() as Color | null;
    if (!color) return ws.close(CLOSE_DENIED);
    const { seats, room } = this.stored;
    const { id, version, command } = message;
    if (!seats.B || !seats.W) return this.send(ws, { type: 'refused', id, reason: 'waiting' });
    const out = handle(room, color, id, version, command, Date.now());
    if (out.room !== room) {
      this.save({ ...this.stored, room: out.room });
      this.broadcast();
    } else this.send(ws, { type: 'room', room: this.view(color) }); // The sender may have missed a change.
    this.send(ws, out.refused ? { type: 'refused', id, reason: out.refused } : { type: 'done', id });
  }

  override async webSocketClose(ws: WebSocket) {
    ws.serializeAttachment(null);
    this.broadcast(ws);
  }

  override async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  override async alarm() {
    const s = this.stored;
    if (s) {
      const room = expire(s.room, Date.now());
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

  private view(you: Color, leaving?: WebSocket): RoomView {
    const { code, room: { recent: _, clock: __, ...room }, seats } = this.stored!;
    const here = new Set(this.ctx.getWebSockets().filter((w) => w !== leaving && w.readyState === WebSocket.OPEN).map((w) => w.deserializeAttachment()));
    return { ...room, clock: clockView(this.stored!.room, Date.now()), code, you, seated: { B: !!seats.B, W: !!seats.W }, present: { B: here.has('B'), W: here.has('W') } };
  }

  private broadcast(leaving?: WebSocket) {
    if (!this.stored) return;
    for (const ws of this.ctx.getWebSockets()) {
      const color = ws.deserializeAttachment() as Color | null;
      if (color && ws !== leaving) this.send(ws, { type: 'room', room: this.view(color, leaving) });
    }
  }

  private send(ws: WebSocket, message: ServerMessage) {
    try {
      ws.send(JSON.stringify(message));
    } catch { /* Already closing; the player gets the room again on reconnect. */ }
  }
}

/** How rooms of a game other than Go are found and made, or null if there is no such game. */
function roomKind(env: Env, name: string): Pick<RoomRoute, 'room' | 'plan'> | null {
  const boards = roomsOf(env, name);
  if (boards) {
    const room = (code: string) => boards.getByName(code) as unknown as RoomStub;
    return {
      room,
      plan: ({ settings, first, open }, token) => {
        const checked = readSettings(settings);
        return checked && (first === 0 || first === 1) ? (code, person) => room(code).create(code, checked, first, token, person, open === true) : null;
      },
    };
  }
  return tablesOf(env, name);
}

function cardTables<H, O, A, V>(game: CardGame<H, O, A, V>, rooms: { getByName(code: string): unknown }): Pick<RoomRoute, 'room' | 'plan'> {
  const room = (code: string) => rooms.getByName(code) as CardStub;
  return {
    room,
    plan: (body, token) => {
      const plan = readPlan(game, body);
      return plan && ((code, person) => room(code).create(code, plan, token, person));
    },
  };
}

async function route(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const [, rooms, code, action, extra, ...more] = new URL(request.url).pathname.split('/');
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const path = [rooms, code, action, extra, ...more].filter((x) => x !== undefined);
  const kind = roomKind(env, rooms ?? '');
  if (kind) {
    return roomRoute(request, address, path.slice(1), {
      ...kind, createLimit: env.CREATE_LIMIT, joinLimit: env.JOIN_LIMIT, budget: () => takeRoom(env),
      person: async () => {
        const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
        // A room must open even when the members' database does not answer; the game then counts for nobody.
        const member = token ? await memberOf(token, env).catch(() => null) : null;
        return member && { id: member.id, name: member.name, rating: null };
      },
    });
  }
  if (rooms !== 'rooms') {
    if (!(await env.API_LIMIT.limit({ key: address })).success) return Response.json({ error: 'too-many' }, { status: 429 });
    const lobby = env.LOUNGE.getByName('main');
    if (rooms === 'lounge' && action === undefined) {
      if (request.headers.get('Upgrade') === 'websocket' && code === undefined) return lobby.fetch(request);
      return request.method === 'GET' && code ? Response.json({ rooms: await lobby.rooms(code) }) : new Response(null, { status: 404 });
    }
    return (await accountRoute(request, path, env, (users) => ctx.waitUntil(lobby.refresh(users)))) ?? new Response(null, { status: 404 });
  }
  if (extra !== undefined) return new Response(null, { status: 404 });
  const allowed = await (code === undefined ? env.CREATE_LIMIT : env.JOIN_LIMIT).limit({ key: address });
  if (!allowed.success) return Response.json({ error: 'too-many' }, { status: 429 });

  if (code === undefined) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const body = await readBody(request);
    const config = parseConfig(body?.config);
    const { token, color } = body ?? {};
    if (!config || typeof token !== 'string' || !TOKEN.test(token) || (color !== 'B' && color !== 'W')) return Response.json({ error: 'invalid' }, { status: 400 });
    for (;;) {
      const fresh = newCode();
      if (await env.ROOMS.getByName(fresh).create(fresh, config, color, token)) return Response.json({ code: fresh, color }, { status: 201 });
    }
  }
  if (!CODE.test(code)) return Response.json({ error: 'missing' }, { status: 404 });
  const room = env.ROOMS.getByName(code);
  if (action === 'join' && request.method === 'POST') {
    const token = (await readBody(request))?.token;
    if (typeof token !== 'string' || !TOKEN.test(token)) return Response.json({ error: 'invalid' }, { status: 400 });
    const joined = await room.join(token);
    return typeof joined === 'string' ? Response.json({ error: joined }, { status: joined === 'full' ? 409 : 404 }) : Response.json({ code, color: joined.color });
  }
  if (action === 'ws' && request.headers.get('Upgrade') === 'websocket') return room.fetch(request);
  return new Response(null, { status: 404 });
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin');
    // Browsers always send Origin here, so other websites cannot use a visitor's browser to reach rooms.
    if (!origin || !env.ALLOWED_ORIGINS.split(' ').includes(origin)) return new Response(null, { status: 403 });
    const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store', Vary: 'Origin' };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const response = await route(request, env, ctx);
    if (response.webSocket) return response;
    const out = new Response(response.body, response);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
  async scheduled(_event, env) {
    await cleanUp(env.DB, Date.now());
  },
} satisfies ExportedHandler<Env>;
