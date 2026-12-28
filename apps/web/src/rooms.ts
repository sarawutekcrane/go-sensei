import { useEffect, useState, useSyncExternalStore } from 'react';
import { memberToken } from './account/auth.ts';
import { MEMBERS, ONLINE_URL } from './env.ts';
import { readName } from './nickname.tsx';

/** Close codes after which the client must not retry. The same for every kind of room on the server. */
const CLOSE_DENIED = 4001;
const CLOSE_GONE = 4004;
const CODE = /^[A-HJ-NP-Z2-9]{10}$/;

/** This device's place in a room. The token is the only proof of who the player is, so it stays on the device. */
export interface Membership { token: string; joined: boolean; at: number }

const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

export type OnlineProblem = 'unreachable' | 'missing' | 'full' | 'too-many' | 'full-today' | 'full-bots' | 'paused';
export class OnlineError extends Error {
  readonly problem: OnlineProblem;
  constructor(problem: OnlineProblem) {
    super(problem);
    this.problem = problem;
  }
}

const PROBLEMS: Record<number, OnlineProblem> = { 404: 'missing', 409: 'full', 429: 'too-many', 503: 'full-today', 507: 'full-bots', 423: 'paused' };

async function post(path: string, body: object): Promise<{ code: string }> {
  let r: Response;
  // Without a working sign-in the player joins with the nickname only.
  const member = MEMBERS ? await memberToken().catch(() => null) : null;
  const name = readName();
  try {
    r = await fetch(`${ONLINE_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(member && { Authorization: `Bearer ${member}` }) }, body: JSON.stringify({ ...body, ...(name && { name }) }), signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new OnlineError('unreachable');
  }
  if (r.ok) return r.json();
  throw new OnlineError(PROBLEMS[r.status] ?? 'unreachable');
}

/** Accepts a bare code, in any case and with spaces or dashes, or a whole invitation link. */
export function readCode(text: string): string | null {
  const last = text.trim().split('/').pop()!.toUpperCase().replace(/[\s-]/g, '');
  return CODE.test(last) ? last : null;
}

export interface Connection<V, C, R> {
  room: V | null;
  status: 'connecting' | 'open' | 'gone' | 'denied';
  /** A command that the server has not confirmed yet. It is sent again after a reconnect. */
  pending: C | null;
  refused: R | null;
  /** When `room` arrived, by this device's clock. */
  at: number;
}

const PING_EVERY = 20_000;
const PONG_WITHIN = 8_000;

type Sent<C> = { type: 'command'; id: string; version: number; command: C };
type Received<V, R> = { type: 'room'; room: V } | { type: 'done'; id: string } | { type: 'refused'; id: string; reason: R };

/** Keeps one player connected to a room: V is what the server shows, C a command, R a reason to refuse it. */
class RoomClient<V extends { version: number }, C, R> {
  snapshot: Connection<V, C, R> = { room: null, status: 'connecting', pending: null, refused: null, at: 0 };
  private listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private pending: Sent<C> | null = null;
  private retry = 0;
  private timer = 0;
  private heartbeat = 0;
  private pong = 0;
  private url: string;
  private token: string;

  constructor(url: string, token: string) {
    this.url = url;
    this.token = token;
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  private set(next: Partial<Connection<V, C, R>>) {
    this.snapshot = { ...this.snapshot, ...next };
    this.listeners.forEach((l) => l());
  }

  start() {
    addEventListener('online', this.wake);
    document.addEventListener('visibilitychange', this.wake);
    this.connect();
  }
  stop() {
    removeEventListener('online', this.wake);
    document.removeEventListener('visibilitychange', this.wake);
    this.drop();
  }

  /** Phones suspend pages in the background, so returning to the game checks the connection at once. */
  private wake = () => {
    if (document.visibilityState !== 'visible') return;
    if (this.ws?.readyState === WebSocket.OPEN) this.ping();
    else if (this.snapshot.status === 'connecting' || this.snapshot.status === 'open') {
      this.retry = 0;
      this.connect();
    }
  };

  private drop() {
    clearTimeout(this.timer);
    clearInterval(this.heartbeat);
    clearTimeout(this.pong);
    this.pong = 0;
    const ws = this.ws;
    this.ws = null; // Its later events are ignored.
    ws?.close();
  }

  private connect() {
    this.drop();
    const ws = new WebSocket(this.url);
    this.ws = ws;
    // A connection attempt can hang for minutes on a bad network.
    this.timer = window.setTimeout(() => this.ws === ws && this.lost(), 10_000);
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.send({ type: 'hello', token: this.token });
      this.heartbeat = window.setInterval(() => this.ping(), PING_EVERY);
    };
    ws.onmessage = (e: MessageEvent<string>) => {
      if (this.ws !== ws) return;
      clearTimeout(this.pong);
      this.pong = 0;
      if (e.data !== 'pong') this.receive(JSON.parse(e.data) as Received<V, R>);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      if (e.code === CLOSE_DENIED || e.code === CLOSE_GONE) {
        this.drop();
        this.set({ status: e.code === CLOSE_GONE ? 'gone' : 'denied' });
      } else this.lost();
    };
  }

  private lost() {
    this.drop();
    this.set({ status: 'connecting' });
    const wait = Math.min(15_000, 500 * 2 ** this.retry++) * (0.75 + Math.random() / 2);
    this.timer = window.setTimeout(() => this.connect(), wait);
  }

  private ping() {
    if (this.pong) return;
    this.ws?.send('ping');
    this.pong = window.setTimeout(() => this.lost(), PONG_WITHIN);
  }

  private send(m: Sent<C> | { type: 'hello'; token: string }) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  private receive(m: Received<V, R>) {
    if (m.type === 'room') {
      const back = this.snapshot.status !== 'open';
      if (back) {
        clearTimeout(this.timer);
        this.retry = 0;
      }
      this.set({ room: m.room, at: Date.now(), status: 'open' });
      if (back && this.pending) this.send(this.pending);
    } else if (m.id === this.pending?.id) {
      this.pending = null;
      this.set({ pending: null, refused: m.type === 'refused' ? m.reason : null });
    }
  }

  /** One command at a time; a new one waits until the last is confirmed. */
  command = (command: C) => {
    const { room } = this.snapshot;
    if (!room || this.pending) return;
    this.pending = { type: 'command', id: crypto.randomUUID(), version: room.version, command };
    this.set({ pending: command, refused: null });
    this.send(this.pending);
  };
}

function useRoomClient<V extends { version: number }, C, R>(url: string, token: string): Connection<V, C, R> & { send: (c: C) => void } {
  const [client] = useState(() => new RoomClient<V, C, R>(url, token));
  useEffect(() => {
    client.start();
    return () => client.stop();
  }, [client]);
  const snapshot = useSyncExternalStore(client.subscribe, () => client.snapshot);
  return { ...snapshot, send: client.command };
}

/** Rooms of one game on the server. `path` is their address there, `route` the game's address in the app. */
export function roomsOf<V extends { version: number }, C, R>({ key, path, route }: { key: string; path: string; route: string }) {
  const memberships = (): Record<string, Membership> => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, Membership>;
    } catch {
      return {};
    }
  };
  const remember = (code: string, m: Membership | null) => {
    const { [code]: _, ...rest } = memberships();
    localStorage.setItem(key, JSON.stringify(m ? { ...rest, [code]: m } : rest));
  };
  const forget = (code: string) => remember(code, null);
  return {
    memberships,
    forget,
    async create(settings: object): Promise<string> {
      const token = newToken();
      const { code } = await post(path, { ...settings, token });
      remember(code, { token, joined: true, at: Date.now() });
      return code;
    },
    async join(code: string): Promise<void> {
      // Saved before asking, so a retry after a lost reply takes the same seat instead of finding the room full.
      const token = memberships()[code]?.token ?? newToken();
      remember(code, { token, joined: false, at: Date.now() });
      try {
        await post(`${path}/${code}/join`, { token });
      } catch (e) {
        if (e instanceof OnlineError && (e.problem === 'missing' || e.problem === 'full')) forget(code);
        throw e;
      }
      remember(code, { token, joined: true, at: Date.now() });
    },
    /** Takes the seat the matchmaker gave this player. */
    take(code: string, token: string) {
      remember(code, { token, joined: true, at: Date.now() });
    },
    link: (code: string) => `${location.origin}${import.meta.env.BASE_URL}#/${route}/${code}`,
    useRoom: (code: string, token: string) => useRoomClient<V, C, R>(`${ONLINE_URL.replace(/^http/, 'ws')}${path}/${code}/ws`, token),
  };
}
export type Rooms<V extends { version: number }, C, R> = ReturnType<typeof roomsOf<V, C, R>>;
