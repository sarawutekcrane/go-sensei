import { useSyncExternalStore } from 'react';
import type { LoungeIn, LoungeOut, Person, SeekMode } from '@go-sensei/board';
import { MEMBERS, ONLINE_URL } from '../env.ts';
import { readName } from '../nickname.tsx';
import { memberToken } from './auth.ts';

export interface Invite { from: Person; game: string; code: string }
interface State {
  open: boolean;
  /** Friends who are online. */
  online: ReadonlySet<string>;
  /** Grows when the friend list changed on the server. */
  friendsVersion: number;
  invites: readonly Invite[];
  seeking: { game: string; mode: SeekMode; since: number; /** Similar skill was asked for, but there are too few statistics. */ unknown?: boolean } | null;
  refused: Extract<LoungeOut, { type: 'refused' }>['reason'] | 'unreachable' | null;
  matched: { game: string; code: string; token: string } | null;
}

const START: State = { open: false, online: new Set(), friendsVersion: 0, invites: [], seeking: null, refused: null, matched: null };
let state = START;
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
export const useLounge = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => void listeners.delete(l);
}, () => state);

let socket: WebSocket | null = null;
let wanted = false;
let member = false;
let retry = 0;
let timer = 0;
let heartbeat = 0;

const send = (m: LoungeIn) => socket?.readyState === WebSocket.OPEN && socket.send(JSON.stringify(m));

function receive(m: LoungeOut) {
  switch (m.type) {
    case 'online': return set({ online: new Set(m.friends) });
    case 'friends': return set({ friendsVersion: state.friendsVersion + 1 });
    case 'invited': return set({ invites: [...state.invites.filter((i) => i.code !== m.code), m].slice(-3) });
    case 'matched': return set({ matched: m, seeking: null });
    case 'refused': return set({ refused: m.reason, seeking: m.reason === 'offline' ? state.seeking : null });
    case 'seeking': return state.seeking && set({ seeking: { ...state.seeking, unknown: state.seeking.mode === 'skill' && m.mode === 'random' } });
  }
}

async function connect() {
  clearTimeout(timer);
  if (socket || !wanted || !ONLINE_URL) return;
  const ws = new WebSocket(`${ONLINE_URL.replace(/^http/, 'ws')}/lounge`);
  socket = ws;
  const token = member ? await memberToken().catch(() => null) : null;
  ws.onmessage = (e: MessageEvent<string>) => { if (e.data !== 'pong') receive(JSON.parse(e.data) as LoungeOut); };
  const greet = () => {
    if (socket !== ws) return;
    retry = 0;
    const name = readName();
    send({ type: 'hello', ...(name && { name }), ...(token && { member: token }) });
    if (state.seeking) send({ type: 'seek', game: state.seeking.game, mode: state.seeking.mode });
    heartbeat = window.setInterval(() => ws.send('ping'), 25_000);
    set({ open: true });
  };
  if (ws.readyState === WebSocket.OPEN) greet();
  else ws.onopen = greet;
  const lost = () => {
    if (socket !== ws) return;
    close();
    if (!wanted) return;
    retry++;
    // Someone who waits for a game should know; showing friends can wait quietly.
    if (retry > 2 && state.seeking) set({ seeking: null, refused: 'unreachable' });
    timer = window.setTimeout(() => void connect(), Math.min(60_000, 1000 * 2 ** retry) * (0.7 + Math.random() * 0.6));
  };
  ws.onclose = lost;
  if (ws.readyState > WebSocket.OPEN) lost();
}
function close() {
  clearInterval(heartbeat);
  clearTimeout(timer);
  const ws = socket;
  socket = null;
  ws?.close();
  if (state.open) set({ open: false, online: new Set() });
}

/** Members stay connected while the app is on the screen, so friends can see them. Guests connect only to find a game. */
function settle() {
  const want = (member && document.visibilityState === 'visible') || !!state.seeking;
  if (want === wanted && (socket || !want)) return;
  wanted = want;
  if (want) void connect();
  else close();
}
document.addEventListener('visibilitychange', settle);
addEventListener('online', () => { retry = 0; settle(); });

export function setMember(on: boolean) {
  if (!MEMBERS || on === member) return;
  member = on;
  if (socket) {
    close();
    wanted = false;
  }
  settle();
}
export function seek(game: string, mode: SeekMode) {
  set({ seeking: { game, mode, since: Date.now() }, refused: null, matched: null });
  if (socket) send({ type: 'seek', game, mode });
  settle();
}
export function stopSeeking() {
  if (!state.seeking) return set({ refused: null });
  send({ type: 'cancel' });
  set({ seeking: null, refused: null });
  settle();
}
export const takeMatch = () => set({ matched: null });
export const dismissInvite = (code: string) => set({ invites: state.invites.filter((i) => i.code !== code) });
export const invite = (friend: string, game: string, code: string) => {
  set({ refused: null });
  send({ type: 'invite', friend, game, code });
};
