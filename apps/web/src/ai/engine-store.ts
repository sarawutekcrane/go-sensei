import { KATAGO, KATAGO_BYTES } from './engine-manifest.ts';

/** Separate from the app-shell caches, so app updates never delete or re-download the engine. */
const CACHE = 'go-sensei-engine';

type EngineFile = (typeof KATAGO.files)[number];
/** Keyed by hash: a different model version is a different entry, and the old one stays until replaced. */
const keyOf = (f: EngineFile) => `${import.meta.env.BASE_URL}engine-store/${f.sha256}`;

class IntegrityError extends Error {}

async function verify(f: EngineFile, data: ArrayBuffer): Promise<boolean> {
  if (data.byteLength !== f.bytes) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('') === f.sha256;
}

async function download(f: EngineFile, onBytes: (got: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(import.meta.env.BASE_URL + f.path, { cache: 'no-store' });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.byteLength;
    onBytes(Math.min(got, f.bytes));
  }
  return new Blob(chunks).arrayBuffer();
}

/**
 * The engine's files, checked against their recorded hashes. A file that is already on this device is used again; one that
 * is missing or damaged is downloaded. Keeping a copy is a convenience: without room for it the game goes on all the same.
 */
export async function loadEngine(onProgress: (share: number) => void): Promise<Record<EngineFile['id'], ArrayBuffer>> {
  const cache = await globalThis.caches?.open(CACHE).catch(() => undefined);
  const out: Partial<Record<EngineFile['id'], ArrayBuffer>> = {};
  let done = 0;
  for (const f of KATAGO.files) {
    const kept = await (await cache?.match(keyOf(f)))?.arrayBuffer();
    if (kept && await verify(f, kept)) out[f.id] = kept;
    else {
      const data = await download(f, (got) => onProgress((done + got) / KATAGO_BYTES));
      if (!await verify(f, data)) throw new IntegrityError(f.path);
      await cache?.put(keyOf(f), new Response(data)).catch(() => undefined);
      out[f.id] = data;
    }
    done += f.bytes;
    onProgress(done / KATAGO_BYTES);
  }
  return out as Record<EngineFile['id'], ArrayBuffer>;
}
