import { DurableObject } from 'cloudflare:workers';
import type { OpenRoom, Person } from '@go-sensei/board';
import { isLevel, newTable, readTableSettings, secure, tableRules, type CardGame, type Level, type Table, type TableRefusal, type TableSettings, type TableView } from '@go-sensei/cards';
import { CLOSE_DENIED, CLOSE_GONE, CLOSE_TOO_FAST, TOKEN } from '@go-sensei/online';
import { recordSittings, skillOf, type Sitting } from './accounts/sittings.ts';
import type { Budget, LoungeStub } from './board-room.ts';
import { DAY, MAX_MESSAGES, MAX_SOCKETS, WINDOW, sha256 } from './shared.ts';

interface Stored<H, O> {
  code: string;
  table: Table<H, O>;
  /** Anyone may join from the list of open rooms while there is a free chair. */
  open: boolean;
  listed: boolean;
  /** Members at the table by the id of their seat, with what they have done since they sat down. */
  people?: Record<string, Guest>;
  /** Sittings that the members' database has not confirmed yet. */
  unsent?: Sitting[];
  updatedAt: number;
}

type Counts = Pick<Sitting, 'hands' | 'wins' | 'draws' | 'gain'>;
interface Guest {
  user: string;
  /** The place on the matchmaker's scale when they sat down. */
  skill: number | null;
  since: number;
  done: Partial<Record<Sitting['kind'], Counts>>;
}

export interface CardEnv {
  DB: D1Database;
  LOUNGE: DurableObjectNamespace<LoungeStub>;
  BUDGET: DurableObjectNamespace<Budget>;
  /** Most steps a day at all card tables together. A step costs about one stored row. */
  STEP_BUDGET: number;
}

/** What a request may ask for when it opens a table. */
export interface TablePlan<O> { settings: TableSettings; options: O; /** The other chairs: a computer player's level, or null for a free one. */ others: (Level | null)[]; open: boolean }

/** The table that the matchmaker opens for two people who found no other. Anyone may still join. */
export const usualPlan = <O>(game: { usual: O; maxSeats: number }): TablePlan<O> => ({
  settings: { time: 30, grace: 60, speed: 'normal' }, options: game.usual, others: Array<null>(Math.min(game.maxSeats, 4) - 1).fill(null), open: true,
});

/** What the routes need from a table, whatever its game. */
export interface CardStub {
  create(code: string, plan: TablePlan<unknown>, token: string, person: Person | null): Promise<boolean>;
  join(token: string, person: Person | null): Promise<'ok' | 'missing' | 'full'>;
  fetch(request: Request): Promise<Response>;
}

/** Steps a table takes from the day's budget at once. */
const CHUNK = 300;
/** Waits up to this long are timed in memory, which costs no stored row; an alarm follows in case the memory is lost. */
const SHORT = 10_000;
const SPARE = 60_000;
/** Marks on bingo cards wait this long to be stored together, unless the next ball stores them anyway. */
const LAZY = 5_000;
/** Waits this long before trying the members' database again. */
const RETRY = 60_000;

export function readPlan<H, O, A, V>(game: CardGame<H, O, A, V>, body: Record<string, unknown>): TablePlan<O> | null {
  const settings = readTableSettings(body.settings);
  const options = game.readOptions(body.options);
  const { others, open } = body;
  if (!settings || !options || !Array.isArray(others) || others.length + 1 < Math.max(2, game.minSeats) || others.length + 1 > game.maxSeats) return null;
  if (!others.every((x: unknown): x is Level | null => x === null || isLevel(x))) return null;
  if (game.fits && !game.fits(options, others.length + 1)) return null;
  return { settings, options, others, open: open === true };
}

/**
 * A card table for several people and computer players. It deals, keeps every closed card to itself, and sends each
 * person only what their seat may see. A seat belongs to the SHA-256 of its owner's secret.
 */
export function cardRoom<H, O, A, V>(name: string, game: CardGame<H, O, A, V>) {
  const rules = tableRules(game);
  return class extends DurableObject<CardEnv> {
    stored: Stored<H, O> | undefined;
    traffic = new WeakMap<WebSocket, { from: number; count: number }>();
    timer: ReturnType<typeof setTimeout> | undefined;
    lazy: ReturnType<typeof setTimeout> | undefined;
    /** When the stored alarm rings, or null if that is not known. */
    alarmAt: number | null = null;
    asking = false;
    reporting = false;
    /** When an unconfirmed report is tried again. */
    retryAt = 0;

    constructor(ctx: DurableObjectState, env: CardEnv) {
      super(ctx, env);
      this.stored = ctx.storage.kv.get<Stored<H, O>>('table');
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }

    async create(code: string, plan: TablePlan<unknown>, token: string, person: Person | null): Promise<boolean> {
      const id = await sha256(token);
      const guest = await this.guest(person);
      if (this.stored) return false;
      const now = Date.now();
      const empty = { ...newTable<H, O>(plan.options as O, plan.settings, plan.others.length + 1), limit: 0, ...(plan.open && { open: true }) };
      let { table } = rules.sit(empty, id, person?.name ?? null)!;
      for (const [i, level] of plan.others.entries()) if (level !== null) ({ table } = rules.handle(table, 0, `chair-${i}`, 0, { type: 'bot', seat: i + 1, level }, now, secure));
      this.save({ code, table, open: plan.open, listed: false, updatedAt: 0, ...(guest && { people: { [id]: guest } }) });
      return true;
    }

    /** Takes a free chair. Repeating it with the same secret keeps the same one, so a lost reply is harmless. */
    async join(token: string, person: Person | null): Promise<'ok' | 'missing' | 'full'> {
      const id = await sha256(token);
      const guest = await this.guest(person);
      const s = this.stored;
      if (!s || s.table.closed) return 'missing';
      if (this.seatOf(id) >= 0) return 'ok';
      const sat = rules.sit(s.table, id, person?.name ?? null);
      if (!sat) return 'full';
      // One member on two devices counts only for the first chair.
      if (guest && !Object.values(s.people ?? {}).some((p) => p.user === guest.user)) this.stored = { ...s, people: { ...s.people, [id]: guest } };
      this.change(sat.table);
      return 'ok';
    }

    async guest(person: Person | null): Promise<Guest | null> {
      // The table opens even when the members' database does not answer.
      return person?.id ? { user: person.id, skill: await skillOf(this.env.DB, person.id, name).catch(() => null), since: Date.now(), done: {} } : null;
    }

    seatOf(id: string | null): number {
      return this.stored?.table.seats.findIndex((s) => s !== null && s.id === id && s.bot === null) ?? -1;
    }

    save(next: Stored<H, O>) {
      clearTimeout(this.lazy ?? null);
      this.lazy = undefined;
      const present = next.table.seats.some((s) => s && s.bot === null && this.present(s.id));
      const listed = next.open && !next.table.closed && present && next.table.seats.includes(null);
      this.stored = { ...next, listed, updatedAt: Date.now() };
      this.ctx.storage.kv.put('table', this.stored);
      this.schedule();
      if (listed !== next.listed) this.list(listed);
      this.stockUp();
    }

    /** Stores the next state, and lets go of people who no longer have a chair. */
    change(table: Table<H, O>, leaving?: WebSocket) {
      if (table !== this.stored!.table) this.save(this.count({ ...this.stored!, table }, this.stored!.table));
      for (const ws of this.ctx.getWebSockets()) {
        const id = ws.deserializeAttachment() as string | null;
        if (id === null || ws === leaving) continue;
        const seat = this.seatOf(id);
        if (seat < 0) ws.close(CLOSE_DENIED);
        else this.send(ws, { type: 'room', room: this.view(seat, leaving) });
      }
    }

    /** Counts a hand that has just ended for the members in it, and closes the sittings of those who got up. */
    count(next: Stored<H, O>, before: Table<H, O>): Stored<H, O> {
      if (!next.people) return next;
      const people = { ...next.people };
      const { table } = next;
      if (before.playing && !table.playing && table.hand) {
        const outcomes = game.outcomes(table.hand);
        for (const { seat, won, gain } of outcomes) {
          const id = before.seats[seat]?.id;
          const guest = id === undefined ? undefined : people[id];
          if (!guest) continue;
          const kind = outcomes.some((o) => before.seats[o.seat]!.bot !== null) ? 'mixed' : 'casual';
          const had = guest.done[kind] ?? { hands: 0, wins: 0, draws: 0, gain: 0 };
          people[id!] = { ...guest, done: { ...guest.done, [kind]: { hands: had.hands + 1, wins: had.wins + +(won === true), draws: had.draws + +(won === null), gain: had.gain + gain } } };
        }
      }
      const now = Date.now();
      const unsent = [...(next.unsent ?? [])];
      for (const [id, { user, since, done }] of Object.entries(people)) {
        if (!table.closed && table.seats.some((s) => s?.id === id)) continue;
        delete people[id];
        for (const [kind, counts] of Object.entries(done) as [Sitting['kind'], Counts][]) unsent.push({ id: `${next.code}-${id.slice(0, 12)}-${since}-${kind}`, user, game: name, kind, ...counts, seconds: Math.round((now - since) / 1000), ended: now });
      }
      if (unsent.length > (next.unsent?.length ?? 0)) {
        this.retryAt = now + RETRY;
        this.ctx.waitUntil(this.report());
      }
      return { ...next, people, unsent };
    }

    /** Hands finished sittings to the members' database. The alarm tries again if it fails, and a repeat changes nothing. */
    async report() {
      await Promise.resolve(); // Lets the change that is being made be stored first.
      const sent = this.stored?.unsent ?? [];
      if (sent.length === 0 || this.reporting) return;
      this.reporting = true;
      try {
        await recordSittings(this.env.DB, sent);
        const s = this.stored!;
        this.save({ ...s, unsent: s.unsent!.filter((x) => !sent.includes(x)) });
      } catch (e) {
        console.error('Sittings could not be stored yet', e instanceof Error ? e.message : '');
        this.ctx.waitUntil(this.env.BUDGET.getByName('rooms').note('results-late').then(() => undefined, () => undefined));
        this.retryAt = Date.now() + RETRY;
        this.schedule();
      }
      this.reporting = false;
    }

    list(on: boolean) {
      const { code, table, people } = this.stored!;
      const lounge = this.env.LOUNGE.getByName('main');
      const { time, grace } = table.settings;
      const room: OpenRoom = { game: name, code, settings: { time, grace }, host: table.seats[table.host]?.name ?? null, at: Date.now(), skill: people?.[table.seats[table.host]?.id ?? '']?.skill ?? null };
      this.ctx.waitUntil((on ? lounge.list(room) : lounge.unlist(code)).catch(() => undefined));
    }

    /** Takes more steps from the day's budget before the table runs out, so that card tables cannot use up what Go's rooms need. */
    stockUp() {
      const { table } = this.stored!;
      if (this.asking || table.closed || table.step + CHUNK / 3 < table.limit!) return;
      this.asking = true;
      this.ctx.waitUntil((async () => {
        const granted = await this.env.BUDGET.getByName('rooms').takeSteps(CHUNK, this.env.STEP_BUDGET).catch(() => false);
        if (granted && this.stored) {
          const now = this.stored.table;
          this.change(rules.allow(now, Math.max(now.limit!, now.step) + CHUNK));
        }
        this.asking = false;
      })());
    }

    /** Wakes the table when it next changes by itself, or when it has expired. */
    schedule() {
      clearTimeout(this.timer ?? null);
      const s = this.stored!;
      const now = Date.now();
      const retry = s.unsent?.length ? Math.max(this.retryAt, now + 1000) : null;
      const due = retry === null ? rules.due(s.table) : Math.min(rules.due(s.table) ?? Infinity, retry);
      const wait = due === null ? Infinity : due - now;
      if (wait <= SHORT) this.timer = setTimeout(() => this.run(), Math.max(0, wait));
      const at = wait <= SHORT ? due! + SPARE / 2 : Math.min(due ?? Infinity, s.updatedAt + DAY);
      const latest = wait <= SHORT ? due! + SPARE : at;
      // Every alarm costs a stored row, so one that rings early enough is kept.
      if (this.alarmAt !== null && this.alarmAt > now && this.alarmAt <= latest) return;
      this.alarmAt = at;
      void this.ctx.storage.setAlarm(at);
    }

    run() {
      const s = this.stored;
      if (!s) return;
      if (s.unsent?.length && this.retryAt <= Date.now()) this.ctx.waitUntil(this.report());
      const table = rules.tick(s.table, Date.now(), secure);
      if (table === s.table) this.schedule();
      else this.change(table);
    }

    override async alarm() {
      this.alarmAt = null;
      const s = this.stored;
      if (s && ((s.unsent?.length && s.updatedAt + 7 * DAY > Date.now()) || rules.due(s.table) !== null || s.updatedAt + DAY > Date.now())) return this.run();
      this.stored = undefined;
      for (const ws of this.ctx.getWebSockets()) ws.close(CLOSE_GONE);
      await this.ctx.storage.deleteAll();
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
        const id = TOKEN.test(message.token) ? await sha256(message.token) : null;
        const seat = this.seatOf(id);
        if (seat < 0) return ws.close(CLOSE_DENIED);
        ws.serializeAttachment(id);
        this.setAway(seat, null);
        return;
      }
      const seat = this.seatOf(ws.deserializeAttachment() as string | null);
      if (seat < 0) return ws.close(CLOSE_DENIED);
      const { table } = this.stored;
      const { id, version, command } = message;
      const out = rules.handle(table, seat, id, version, command, now, secure);
      if (out.quiet) {
        this.stored = { ...this.stored, table: out.table };
        this.lazy ??= setTimeout(() => this.save(this.stored!), LAZY);
        this.send(ws, { type: 'room', room: this.view(seat) });
      } else if (out.table !== table) this.change(out.table);
      else this.send(ws, { type: 'room', room: this.view(seat) }); // The sender may have missed a change.
      this.send(ws, out.refused ? { type: 'refused', id, reason: out.refused } : { type: 'done', id });
    }

    override async webSocketClose(ws: WebSocket) {
      const id = ws.deserializeAttachment() as string | null;
      ws.serializeAttachment(null);
      const seat = this.seatOf(id);
      if (seat >= 0 && !this.present(id!, ws)) this.setAway(seat, Date.now(), ws);
    }

    override async webSocketError(ws: WebSocket) {
      await this.webSocketClose(ws);
    }

    /** Remembers when someone left. It is stored, because an idle table is unloaded from memory. Coming and going also changes whether the table is listed. */
    setAway(seat: number, at: number | null, leaving?: WebSocket) {
      const s = this.stored!;
      const table = rules.setAway(s.table, seat, at);
      if (table === s.table && s.open && !s.listed) this.save(s);
      else if (at === null) this.stockUp(); // A table that found no capacity asks again when someone comes back.
      this.change(table, leaving);
    }

    present(id: string, leaving?: WebSocket) {
      return this.ctx.getWebSockets().some((w) => w !== leaving && w.readyState === WebSocket.OPEN && w.deserializeAttachment() === id);
    }

    view(seat: number, leaving?: WebSocket): TableView<V, O> {
      const { table, code } = this.stored!;
      return rules.view(table, seat, code, (i) => this.present(table.seats[i]!.id, leaving), Date.now());
    }

    send(ws: WebSocket, message: { type: 'room'; room: TableView<V, O> } | { type: 'done'; id: string } | { type: 'refused'; id: string; reason: TableRefusal }) {
      try {
        ws.send(JSON.stringify(message));
      } catch { /* Already closing; the player gets the table again on reconnect. */ }
    }
  };
}
