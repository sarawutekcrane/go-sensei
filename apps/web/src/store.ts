/** Saved games in one IndexedDB database. Each kind of game record has its own, so changing one never touches another. */
export interface Saved { id: string; updatedAt: number }

const STORE = 'games';

export function createStore<T extends Saved>(database: string, pending: string) {
  let connection: Promise<IDBDatabase> | null = null;

  /** One long-lived connection; reopening for every move would slow saves down. */
  function open(): Promise<IDBDatabase> {
    connection ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(database, 1);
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

  async function run<R>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> {
    const db = await open();
    return new Promise<R>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  }

  /**
   * IndexedDB writes are asynchronous and are dropped if the page is closed or killed mid-write, so the record
   * is first journaled synchronously and recovered on the next start.
   */
  async function save(g: T): Promise<void> {
    const journal = JSON.stringify(g);
    try {
      localStorage.setItem(pending, journal);
    } catch { /* Journal is best effort; the IndexedDB write below still reports failure. */ }
    await run('readwrite', (s) => s.put(g));
    if (localStorage.getItem(pending) === journal) localStorage.removeItem(pending);
  }

  async function recover(): Promise<void> {
    const journal = localStorage.getItem(pending);
    if (!journal) return;
    const g = JSON.parse(journal) as T;
    const old = await run<T | undefined>('readonly', (s) => s.get(g.id));
    if (!old || old.updatedAt <= g.updatedAt) await run('readwrite', (s) => s.put(g));
    if (localStorage.getItem(pending) === journal) localStorage.removeItem(pending);
  }
  const recovered = recover().catch(() => undefined);

  return {
    save,
    async load(id: string): Promise<T | undefined> {
      await recovered;
      return run<T | undefined>('readonly', (s) => s.get(id));
    },
    remove: (id: string) => run('readwrite', (s) => s.delete(id)),
    async list(): Promise<T[]> {
      await recovered;
      return (await run<T[]>('readonly', (s) => s.getAll())).sort((a, b) => b.updatedAt - a.updatedAt);
    },
  };
}
