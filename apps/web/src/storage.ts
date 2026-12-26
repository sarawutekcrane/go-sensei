import type { EngineId, Level } from '@go-sensei/ai';
import type { PositionNote } from '@go-sensei/coach';
import type { Action, Clock, Color, GameConfig, Marks } from '@go-sensei/rules';
import { stored } from './env.ts';

export type GameResult =
  | { kind: 'score'; winner: Color | null; margin: number; marks: Marks }
  | { kind: 'resign'; winner: Color }
  | { kind: 'time'; winner: Color }
  | { kind: 'no-result'; winner: null };

export interface Opponent {
  human: Color;
  engine: EngineId;
  level: Level;
  /** The engine that began the game, when the player had to replace it because it stopped working. */
  first?: EngineId;
}

export interface GameRecord {
  v: 1;
  id: string;
  mode: 'local' | 'ai' | 'online';
  /** Set when mode is 'ai'. */
  ai?: Opponent;
  /** This player's colour when mode is 'online'. */
  you?: Color;
  createdAt: number;
  updatedAt: number;
  config: GameConfig;
  /** Read from a file, and not played on since. */
  imported?: boolean;
  actions: Action[];
  result: GameResult | null;
  /** Time left in a timed game on this device. */
  clock?: Clock;
  /** The coach's estimate before each move and after the last, once the player asked for a review. */
  review?: (PositionNote | null)[];
}

const DB = stored('go-sensei');
const STORE = 'games';

let connection: Promise<IDBDatabase> | null = null;

/** One long-lived connection; reopening for every move would slow saves down. */
function open(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => {
      const db = req.result;
      const drop = () => { connection = null; };
      db.onclose = drop; // The browser may close it, e.g. when storage is evicted.
      db.onversionchange = () => {
        db.close();
        drop();
      };
      resolve(db);
    };
    req.onerror = () => {
      connection = null;
      reject(req.error);
    };
  });
  return connection;
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

const PENDING = stored('go-sensei-pending');

/**
 * IndexedDB writes are asynchronous and are dropped if the page is closed or killed mid-write, so the record
 * is first journaled synchronously and recovered on the next start.
 */
export async function saveGame(g: GameRecord): Promise<void> {
  const journal = JSON.stringify(g);
  try {
    localStorage.setItem(PENDING, journal);
  } catch { /* Journal is best effort; the IndexedDB write below still reports failure. */ }
  await run('readwrite', (s) => s.put(g));
  if (localStorage.getItem(PENDING) === journal) localStorage.removeItem(PENDING);
}

async function recover(): Promise<void> {
  const journal = localStorage.getItem(PENDING);
  if (!journal) return;
  const pending = JSON.parse(journal) as GameRecord;
  const stored = await run<GameRecord | undefined>('readonly', (s) => s.get(pending.id));
  if (!stored || stored.updatedAt <= pending.updatedAt) await run('readwrite', (s) => s.put(pending));
  if (localStorage.getItem(PENDING) === journal) localStorage.removeItem(PENDING);
}
const recovered = recover().catch(() => undefined);

export async function loadGame(id: string): Promise<GameRecord | undefined> {
  await recovered;
  return run<GameRecord | undefined>('readonly', (s) => s.get(id));
}

export const deleteGame = (id: string) => run('readwrite', (s) => s.delete(id));

export async function listGames(): Promise<GameRecord[]> {
  await recovered;
  return (await run<GameRecord[]>('readonly', (s) => s.getAll())).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function createGame(config: GameConfig, ai?: Opponent): GameRecord {
  const now = Date.now();
  return { v: 1, id: crypto.randomUUID(), mode: ai ? 'ai' : 'local', ...(ai && { ai }), createdAt: now, updatedAt: now, config, actions: [], result: null };
}
