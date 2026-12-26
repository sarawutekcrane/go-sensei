/// <reference lib="webworker" />
import createKataGo from 'virtual:katago-glue';
import type { KataGoReply } from '@go-sensei/ai';
import type { KataGoIn, KataGoOut } from './protocol.ts';

declare const self: DedicatedWorkerGlobalScope;

// The engine receives its files from the page. Removing network access here means it cannot reach a server.
const blocked = () => { throw new Error('Network access is disabled in the engine worker'); };
Object.assign(self, { fetch: blocked, XMLHttpRequest: blocked, WebSocket: blocked, importScripts: blocked });

const send = (m: KataGoOut) => self.postMessage(m);
let ask: ((query: string) => string) | null = null;
const cancelled = new Set<number>();

/** Visits per slice. Between slices the worker reads its messages, so cancelling takes effect quickly. */
const SLICE = 8;

async function load(wasm: ArrayBuffer, model: ArrayBuffer) {
  const engine = await createKataGo({
    instantiateWasm: (imports, done) => {
      WebAssembly.instantiate(wasm, imports).then((r) => done(r.instance), (e: unknown) => send({ type: 'failed', message: String(e) }));
    },
    print: () => undefined,
    printErr: () => undefined,
  });
  engine.FS.writeFile('/net.bin.gz', new Uint8Array(model));
  if (!engine.ccall('kg_init', 'number', ['string'], ['/net.bin.gz'])) throw new Error('kg_init failed');
  ask = (q) => engine.ccall('kg_query', 'string', ['string'], [q]) as string;
}

async function search(m: Extract<KataGoIn, { type: 'search' }>) {
  const start = performance.now();
  let reply: KataGoReply = {};
  for (let visits = Math.min(SLICE, m.query.visits); ; visits = Math.min(visits + SLICE, m.query.visits)) {
    reply = JSON.parse(ask!(JSON.stringify({ ...m.query, visits }))) as KataGoReply;
    if (reply.error) throw new Error(reply.error);
    if (visits >= m.query.visits || performance.now() - start >= m.budgetMs) break;
    await new Promise((r) => setTimeout(r));
    if (cancelled.delete(m.id)) return;
  }
  send({ type: 'result', id: m.id, reply, ms: performance.now() - start });
}

self.onmessage = ({ data }: MessageEvent<KataGoIn>) => {
  if (data.type === 'load') load(data.wasm, data.model).then(() => send({ type: 'ready' }), (e: unknown) => send({ type: 'failed', message: String(e) }));
  else if (data.type === 'cancel') cancelled.add(data.id);
  else search(data).catch((e: unknown) => send({ type: 'error', id: data.id, message: String(e) }));
};
