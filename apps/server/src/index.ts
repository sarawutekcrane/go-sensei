import { DurableObject } from 'cloudflare:workers';
import {
  CLOSE_DENIED, CLOSE_GONE, CLOSE_TOO_FAST, CODE, TOKEN, clockView, deadline, expire, handle, matchedRoom, newRoom, parseConfig, parseMessage,
  type Room, type RoomView, type ServerMessage,
} from '@go-sensei/online';
import { readNickname, readSettings, type Person, type Player, type RoomSettings } from '@go-sensei/board';
import type { CardGame } from '@go-sensei/cards';
import { checkers } from '@go-sensei/checkers';
import { chess } from '@go-sensei/chess';
import { dummy } from '@go-sensei/dummy';
import { makruk } from '@go-sensei/makruk';
import { othello } from '@go-sensei/othello';
import { bingo } from '@go-sensei/bingo';
import { pokdeng } from '@go-sensei/pokdeng';
import { poker } from '@go-sensei/poker';
import type { Color, GameConfig } from '@go-sensei/rules';
import { accountRoute, memberOf, type ApiEnv } from './accounts/api.ts';
import { NEARLY, adminRoute, pausedGames } from './accounts/admin.ts';
import { cleanUp, recordMatch, type FinishedMatch } from './accounts/results.ts';
import { Budget, REFUSED, badName, boardRoom, roomRoute, type Refused, type RoomRoute, type RoomStub } from './board-room.ts';
import { cardRoom, readPlan, usualPlan, type CardStub, type TablePlan } from './card-room.ts';
import { lounge } from './lounge.ts';
import { DAY, MAX_MESSAGES, MAX_SOCKETS, WINDOW, newCode, readBody, sha256 } from './shared.ts';

export { Budget };
export class CheckersRoom extends boardRoom('checkers', checkers) {}
export class ChessRoom extends boardRoom('chess', chess) {}
export class DummyRoom extends cardRoom('dummy', dummy) {}
export class MakrukRoom extends boardRoom('makruk', makruk) {}
export class OthelloRoom extends boardRoom('othello', othello) {}
export class PokDengRoom extends cardRoom('pokdeng', pokdeng) {}
export class BingoRoom extends cardRoom('bingo', bingo) {}
export class PokerRoom extends cardRoom('poker', poker) {}

/** The rooms of a game other than Go, by the game's name in addresses. */
const roomsOf = (env: Env, game: string) => (game === 'othello' ? env.OTHELLO_ROOMS : game === 'checkers' ? env.CHECKERS_ROOMS : game === 'makruk' ? env.MAKRUK_ROOMS : game === 'chess' ? env.CHESS_ROOMS : null);
const tablesOf = (env: Env, name: string): CardTables | null => (name === 'poker' ? cardTables(poker, env.POKER_ROOMS) : name === 'dummy' ? cardTables(dummy, env.DUMMY_ROOMS) : name === 'pokdeng' ? cardTables(pokdeng, env.POKDENG_ROOMS) : name === 'bingo' ? cardTables(bingo, env.BINGO_ROOMS) : null);
const budget = (env: Env) => env.BUDGET.getByName('rooms');
/** Someone with only a nickname. Without one, as in a page from before nicknames, the others see a general word. */
const guest = (name: unknown): Person | null => {
  const nickname = readNickname(name);
  return nickname === null ? null : { id: null, name: nickname, rating: null };
};
async function takeRoom(env: Env): Promise<boolean> {
  if (await budget(env).take(env.ROOM_BUDGET)) return true;
  await budget(env).note('rooms-full');
  return false;
}
/** Why a new room of this game cannot be made now, or null. Computer players come last, because people can play them on their own device. */
async function refusal(env: Env, game: string, bots: boolean): Promise<Refused | null> {
  if ((await pausedGames(env)).has(game)) return 'paused';
  if (bots && (await budget(env).usage()).steps >= env.STEP_BUDGET * NEARLY) return 'full-bots';
  return (await takeRoom(env)) ? null : 'full-today';
}
export class Lounge extends lounge<Env>((env) => ({
  roomOf: (game, code) => ((game === 'go' ? env.ROOMS : roomsOf(env, game))?.getByName(code) as unknown as RoomStub | undefined) ?? null,
  tablesOf: (game) => tablesOf(env, game),
  takeRoom: async (game) => (await refusal(env, game, false)),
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
  POKDENG_ROOMS: DurableObjectNamespace<PokDengRoom>;
  BINGO_ROOMS: DurableObjectNamespace<BingoRoom>;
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
  /** Who sits there, if they gave a name. Older rooms have nobody. */
  people?: { B: Person | null; W: Person | null };
  /** Listed for anyone to join until the second seat is taken. */
  open?: boolean;
  startedAt?: number;
  /** A result that the members' database has not confirmed yet. */
  unsent?: FinishedMatch;
  /** Rating changes of a ranked game. */
  changes?: { B: number; W: number };
  updatedAt: number;
}

/** Waits this long before trying the members' database again. */
const RETRY = 60_000;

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
    if (next.room.clock || next.unsent) this.arm(this.stored); // Otherwise the alarm only deletes old rooms, and may fire early.
  }

  /** Wakes the room when a player runs out of time, even if both are away, or when the room has expired. */
  private arm(s: Stored) {
    void this.ctx.storage.setAlarm(Math.min(s.updatedAt + lifetime(s), deadline(s.room) ?? Infinity, s.unsent ? Date.now() + RETRY : Infinity));
  }

  /** Returns false if the code is already in use. */
  async create(code: string, config: GameConfig, color: Color, token: string, person: Person | null, open: boolean): Promise<boolean> {
    const seat = await sha256(token);
    if (this.stored) return false;
    this.save({ code, room: newRoom(config), seats: { B: null, W: null, [color]: seat }, ...(person && { people: { B: null, W: null, [color]: person } }), ...(open && { open }), updatedAt: 0 });
    await this.ctx.storage.setAlarm(Date.now() + DAY);
    return true;
  }

  /** Seats two players the matchmaker brought together. The first one to move has Black. */
  async createMatch(code: string, settings: RoomSettings, first: Player, tokens: [string, string], people: [Person | null, Person | null]): Promise<boolean> {
    const second = first === 0 ? 1 : 0;
    const seats = { B: await sha256(tokens[first]), W: await sha256(tokens[second]) };
    if (this.stored) return false;
    const now = Date.now();
    this.save({ code, room: matchedRoom(!!settings.ranked, now), seats, people: { B: people[first], W: people[second] }, startedAt: now, updatedAt: 0 });
    return true;
  }

  /** Takes the free seat. Repeating it with the same secret gives the same seat, so a lost reply is harmless. */
  async join(token: string, person: Person | null): Promise<{ color: Color } | 'missing' | 'full'> {
    const seat = await sha256(token);
    const s = this.stored;
    if (!s) return 'missing';
    const mine = this.seatOf(seat);
    if (mine) return { color: mine };
    const color = !s.seats.B ? 'B' : !s.seats.W ? 'W' : null;
    if (!color) return 'full';
    const host = s.people?.B ?? s.people?.W ?? null;
    // Two devices of one member play a friendly game that counts for nobody.
    const guest = person?.id && person.id === host?.id ? { ...person, id: null } : person;
    this.save({ ...s, seats: { ...s.seats, [color]: seat }, ...((host || guest) && { people: { ...(s.people ?? { B: null, W: null }), [color]: guest } }), open: false, startedAt: Date.now() });
    if (s.open) await this.env.LOUNGE.getByName('main').unlist(s.code);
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
      this.setAway(color, null);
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
      this.change(out.room);
      this.broadcast();
    } else this.send(ws, { type: 'room', room: this.view(color) }); // The sender may have missed a change.
    this.send(ws, out.refused ? { type: 'refused', id, reason: out.refused } : { type: 'done', id });
  }

  override async webSocketClose(ws: WebSocket) {
    const color = ws.deserializeAttachment() as Color | null;
    ws.serializeAttachment(null);
    if (color && this.stored && !this.ctx.getWebSockets().some((w) => w !== ws && w.readyState === WebSocket.OPEN && w.deserializeAttachment() === color)) this.setAway(color, Date.now());
    this.broadcast(ws);
  }

  override async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  /** Matched rooms remember when a player left, and an open room is listed only while its host is there. */
  private setAway(color: Color, at: number | null) {
    const s = this.stored!;
    const { matched } = s.room;
    if (matched && !s.room.result && matched.away[color] !== at) this.save({ ...s, room: { ...s.room, matched: { ...matched, away: { ...matched.away, [color]: at } } } });
    if (!s.open) return;
    const lounge = this.env.LOUNGE.getByName('main');
    const { size, time } = s.room.config;
    this.ctx.waitUntil((at === null ? lounge.list({ game: 'go', code: s.code, settings: { time: time?.main || null, grace: null }, size, host: s.people?.[color]?.name ?? null, at: Date.now() }) : lounge.unlist(s.code)).catch(() => undefined));
  }

  /** Saves the next state of the room, and reports the result once if a member took part. */
  private change(room: Room) {
    const s = this.stored!;
    const { result } = room;
    // A game without a result counts for nobody.
    if (!result || s.room.result || result.kind === 'no-result' || !(s.people?.B?.id || s.people?.W?.id)) return this.save({ ...s, room });
    const now = Date.now();
    this.save({
      ...s, room,
      unsent: {
        id: `${s.code}-1`, game: 'go', kind: room.matched?.ranked ? 'ranked' : 'casual', players: [s.people.B?.id ?? null, s.people.W?.id ?? null],
        result: { winner: result.winner === 'B' ? 0 : result.winner === 'W' ? 1 : null, reason: result.kind }, seconds: Math.round((now - (s.startedAt ?? now)) / 1000), ended: now,
      },
    });
    this.ctx.waitUntil(this.report());
  }

  /** Hands the result to the members' database. The alarm tries again if it fails, and a repeat changes nothing. */
  private async report() {
    const m = this.stored?.unsent;
    if (!m) return;
    try {
      const changes = await recordMatch(this.env.DB, m);
      this.save({ ...this.stored!, unsent: undefined, ...(changes && { changes: { B: changes[0], W: changes[1] } }) });
      if (changes) this.broadcast();
    } catch (e) {
      console.error('A result could not be stored yet', e instanceof Error ? e.message : '');
      this.ctx.waitUntil(this.env.BUDGET.getByName('rooms').note('results-late').then(() => undefined, () => undefined));
      await this.ctx.storage.setAlarm(Date.now() + RETRY);
    }
  }

  override async alarm() {
    const s = this.stored;
    if (s) {
      const room = expire(s.room, Date.now());
      if (room !== s.room) {
        this.change(room);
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

  private view(you: Color, leaving?: WebSocket): RoomView {
    const { code, room: { recent: _, clock: __, matched, ...room }, seats, people, changes } = this.stored!;
    const now = Date.now();
    const rival = you === 'B' ? 'W' : 'B';
    const since = matched?.away[rival] ?? null;
    const here = new Set(this.ctx.getWebSockets().filter((w) => w !== leaving && w.readyState === WebSocket.OPEN).map((w) => w.deserializeAttachment()));
    return {
      ...room, ...(matched && { matched: { ranked: matched.ranked, awayFor: since === null || here.has(rival) ? null : Math.max(0, now - since), waited: matched.asked === null ? null : now - matched.asked } }),
      ...(people && { me: people[you]?.name ?? null, rival: people[rival] }), ...(changes && { change: changes[you] }),
      clock: clockView(this.stored!.room, now), code, you, seated: { B: !!seats.B, W: !!seats.W }, present: { B: here.has('B'), W: here.has('W') },
    };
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

export interface CardTables extends Pick<RoomRoute, 'plan'> {
  room(code: string): CardStub;
  /** The table the matchmaker opens. */
  usual: TablePlan<unknown>;
}
function cardTables<H, O, A, V>(game: CardGame<H, O, A, V>, rooms: { getByName(code: string): unknown }): CardTables {
  const room = (code: string) => rooms.getByName(code) as CardStub;
  return {
    room,
    usual: usualPlan(game),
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
  const members = env.MEMBERS === 'on';
  const person = async (name: unknown): Promise<Person | null> => {
    const token = /^Bearer (.+)$/.exec(request.headers.get('Authorization') ?? '')?.[1];
    // A room must open even when the members' database does not answer; the game then counts for nobody.
    const member = members && token ? await memberOf(token, env).catch(() => null) : null;
    return member ? { id: member.id, name: member.name, rating: null } : guest(name);
  };
  const kind = roomKind(env, rooms ?? '');
  if (kind) {
    return roomRoute(request, address, path.slice(1), {
      ...kind, createLimit: env.CREATE_LIMIT, joinLimit: env.JOIN_LIMIT, person,
      refusal: (body) => refusal(env, rooms!, Array.isArray(body.others) && body.others.some((x) => x !== null)),
    });
  }
  if (rooms !== 'rooms') {
    if (!(await env.API_LIMIT.limit({ key: address })).success) return Response.json({ error: 'too-many' }, { status: 429 });
    const lobby = env.LOUNGE.getByName('main');
    if (rooms === 'lounge' && action === undefined) {
      if (request.headers.get('Upgrade') === 'websocket' && code === undefined) return lobby.fetch(request);
      return request.method === 'GET' && code ? Response.json({ rooms: await lobby.rooms(code), low: code !== 'go' && (await budget(env).usage()).rooms >= env.ROOM_BUDGET * NEARLY }) : new Response(null, { status: 404 });
    }
    if (!members) return new Response(null, { status: 404 });
    if (rooms === 'admin') {
      return adminRoute(request, path.slice(1), env, {
        usage: async () => budget(env).usage(), problems: async () => budget(env).problems(), lounge: async () => lobby.counts(),
      }, () => readBody(request));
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
    if (!config || typeof token !== 'string' || !TOKEN.test(token) || (color !== 'B' && color !== 'W') || badName(body?.name)) return Response.json({ error: 'invalid' }, { status: 400 });
    // Go's rooms have no daily limit of their own; the other games' limits keep room for them.
    if ((await pausedGames(env)).has('go')) return Response.json({ error: 'paused' }, { status: REFUSED.paused });
    const host = await person(body?.name);
    for (;;) {
      const fresh = newCode();
      if (await env.ROOMS.getByName(fresh).create(fresh, config, color, token, host, body?.open === true)) return Response.json({ code: fresh, color }, { status: 201 });
    }
  }
  if (!CODE.test(code)) return Response.json({ error: 'missing' }, { status: 404 });
  const room = env.ROOMS.getByName(code);
  if (action === 'join' && request.method === 'POST') {
    const { token, name } = (await readBody(request)) ?? {};
    if (typeof token !== 'string' || !TOKEN.test(token) || badName(name)) return Response.json({ error: 'invalid' }, { status: 400 });
    const joined = await room.join(token, await person(name));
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
    const response = await route(request, env, ctx).catch((e: unknown) => {
      console.error('A request failed', e instanceof Error ? e.message : '');
      ctx.waitUntil(budget(env).note('request-failed').then(() => undefined, () => undefined));
      return Response.json({ error: 'failed' }, { status: 500 });
    });
    if (response.webSocket) return response;
    const out = new Response(response.body, response);
    for (const [k, v] of Object.entries(cors)) out.headers.set(k, v);
    return out;
  },
  async scheduled(_event, env) {
    await cleanUp(env.DB, Date.now());
  },
} satisfies ExportedHandler<Env>;
