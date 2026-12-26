import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  CLOSE_DENIED, CLOSE_GONE, CODE, type ClientMessage, type Command, type Refusal, type RoomView, type ServerMessage,
} from '@go-sensei/online';
import type { Color, GameConfig } from '@go-sensei/rules';

/** Set when the site is built. Empty means online rooms are not available in this build. */
export const ONLINE_URL: string = import.meta.env.VITE_ONLINE_URL ?? '';

/** This device's place in a room. The token is the only proof of who the player is, so it stays on the device. */
export interface Membership { token: string; joined: boolean; at: number }
const KEY = 'go-sensei-rooms';

export function memberships(): Record<string, Membership> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Membership>;
  } catch {
    return {};
  }
}
function remember(code: string, m: Membership | null) {
  const { [code]: _, ...rest } = memberships();
  localStorage.setItem(KEY, JSON.stringify(m ? { ...rest, [code]: m } : rest));
}
export const forget = (code: string) => remember(code, null);

const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');

export type OnlineProblem = 'unreachable' | 'missing' | 'full' | 'too-many';
export class OnlineError extends Error {
  readonly problem: OnlineProblem;
  constructor(problem: OnlineProblem) {
    super(problem);
    this.problem = problem;
  }
}

async function post(path: string, body: object): Promise<{ code: string; color: Color }> {
  let r: Response;
  try {
    r = await fetch(`${ONLINE_URL}/rooms${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new OnlineError('unreachable');
  }
  if (r.ok) return r.json();
  throw new OnlineError(r.status === 404 ? 'missing' : r.status === 409 ? 'full' : r.status === 429 ? 'too-many' : 'unreachable');
}

export async function createRoom(config: GameConfig, color: Color): Promise<string> {
  const token = newToken();
  const { code } = await post('', { config, color, token });
  remember(code, { token, joined: true, at: Date.now() });
  return code;
}

export async function joinRoom(code: string): Promise<void> {
  // Saved before asking, so a retry after a lost reply takes the same seat instead of finding the room full.
  const token = memberships()[code]?.token ?? newToken();
  remember(code, { token, joined: false, at: Date.now() });
  try {
    await post(`/${code}/join`, { token });
  } catch (e) {
    if (e instanceof OnlineError && (e.problem === 'missing' || e.problem === 'full')) forget(code);
    throw e;
  }
  remember(code, { token, joined: true, at: Date.now() });
}

/** Accepts a bare code, in any case and with spaces or dashes, or a whole invitation link. */
export function readCode(text: string): string | null {
  const last = text.trim().split('/').pop()!.toUpperCase().replace(/[\s-]/g, '');
  return CODE.test(last) ? last : null;
}
export const roomLink = (code: string) => `${location.origin}${import.meta.env.BASE_URL}#/online/${code}`;

export interface Connection {
  room: RoomView | null;
  status: 'connecting' | 'open' | 'gone' | 'denied';
  /** A command that the server has not confirmed yet. It is sent again after a reconnect. */
  pending: Command | null;
  refused: Refusal | null;
  /** When `room` arrived, by this device's clock. */
  at: number;
}

const PING_EVERY = 20_000;
const PONG_WITHIN = 8_000;

class RoomClient {
  snapshot: Connection = { room: null, status: 'connecting', pending: null, refused: null, at: 0 };
  private listeners = new Set<() => void>();
  private ws: WebSocket | null = null;
  private pending: Extract<ClientMessage, { type: 'command' }> | null = null;
  private retry = 0;
  private timer = 0;
  private heartbeat = 0;
  private pong = 0;
  private url: string;
  private token: string;

  constructor(code: string, token: string) {
    this.url = `${ONLINE_URL.replace(/^http/, 'ws')}/rooms/${code}/ws`;
    this.token = token;
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  private set(next: Partial<Connection>) {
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
      if (e.data !== 'pong') this.receive(JSON.parse(e.data) as ServerMessage);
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

  private send(m: ClientMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  private receive(m: ServerMessage) {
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
  command = (command: Command) => {
    const { room } = this.snapshot;
    if (!room || this.pending) return;
    this.pending = { type: 'command', id: crypto.randomUUID(), version: room.version, command };
    this.set({ pending: command, refused: null });
    this.send(this.pending);
  };
}

export function useRoom(code: string, token: string): Connection & { send: (c: Command) => void } {
  const [client] = useState(() => new RoomClient(code, token));
  useEffect(() => {
    client.start();
    return () => client.stop();
  }, [client]);
  const snapshot = useSyncExternalStore(client.subscribe, () => client.snapshot);
  return { ...snapshot, send: client.command };
}
