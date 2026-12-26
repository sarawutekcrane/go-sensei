import { stored } from '../env.ts';
import { KATAGO, KATAGO_BYTES } from './engine-manifest.ts';

/** Separate from the app-shell caches, so app updates never delete or re-download the engine. */
const CACHE = stored('go-sensei-engine');

type EngineFile = (typeof KATAGO.files)[number];
/** Keyed by hash: a different model version is a different entry, and the old one stays until replaced. */
const keyOf = (f: EngineFile) => `${import.meta.env.BASE_URL}engine-store/${f.sha256}`;

export type InstallState = 'absent' | 'incomplete' | 'installed';

export class IntegrityError extends Error {}

async function verify(f: EngineFile, data: ArrayBuffer): Promise<boolean> {
  if (data.byteLength !== f.bytes) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') === f.sha256;
}

/** Cheap check for display. The bytes are hashed every time the engine is loaded. */
export async function installState(): Promise<InstallState> {
  if (!('caches' in globalThis)) return 'absent';
  const cache = await caches.open(CACHE);
  const hits = await Promise.all(KATAGO.files.map((f) => cache.match(keyOf(f))));
  const n = hits.filter(Boolean).length;
  return n === 0 ? 'absent' : n === hits.length ? 'installed' : 'incomplete';
}

/** Downloads only what is missing or damaged. Each file is stored only after its hash matches. */
export async function install(onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<void> {
  await navigator.storage?.persist?.().catch(() => false); // A request, not a guarantee.
  const cache = await caches.open(CACHE);
  let done = 0;
  for (const f of KATAGO.files) {
    const existing = await cache.match(keyOf(f));
    if (existing && await verify(f, await existing.arrayBuffer())) {
      done += f.bytes;
      onProgress(done, KATAGO_BYTES);
      continue;
    }
    const res = await fetch(import.meta.env.BASE_URL + f.path, { signal, cache: 'no-store' });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let got = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      chunks.push(value);
      got += value.byteLength;
      onProgress(done + Math.min(got, f.bytes), KATAGO_BYTES);
    }
    const data = await new Blob(chunks).arrayBuffer();
    if (!await verify(f, data)) throw new IntegrityError(f.path);
    await cache.put(keyOf(f), new Response(data));
    done += f.bytes;
  }
}

export const uninstall = () => caches.delete(CACHE);

/** Reads the verified files. A damaged file is removed so that repair downloads only that file. */
export async function readEngine(): Promise<Record<EngineFile['id'], ArrayBuffer>> {
  const cache = await caches.open(CACHE);
  const out: Partial<Record<EngineFile['id'], ArrayBuffer>> = {};
  for (const f of KATAGO.files) {
    const data = await (await cache.match(keyOf(f)))?.arrayBuffer();
    if (!data) throw new IntegrityError(f.path);
    if (!await verify(f, data)) {
      await cache.delete(keyOf(f));
      throw new IntegrityError(f.path);
    }
    out[f.id] = data;
  }
  return out as Record<EngineFile['id'], ArrayBuffer>;
}
