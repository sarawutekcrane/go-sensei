import { PROFILES, deadFromOwnership, planFor, positionQuery, selectMove, type EngineId, type KataGoQuery, type KataGoReply, type MoveRequest, type OpponentMove, type OpponentProvider } from '@go-sensei/ai';
import { replay, type Action, type GameConfig } from '@go-sensei/rules';
import { KATAGO } from './engine-manifest.ts';
import { readEngine } from './engine-store.ts';
import type { KataGoIn, KataGoOut, LightIn, LightOut } from './protocol.ts';

const aborted = () => new DOMException('Cancelled', 'AbortError');
let nextId = 1;

class LocalKataGoProvider implements OpponentProvider {
  readonly id = 'katago';
  readonly name = KATAGO.name;
  readonly version = KATAGO.version;
  private worker: Promise<Worker> | null = null;

  private start(): Promise<Worker> {
    this.worker ??= (async () => {
      const files = await readEngine();
      const worker = new Worker(new URL('./katago.worker.ts', import.meta.url), { type: 'module' });
      try {
        await new Promise<void>((resolve, reject) => {
          worker.onmessage = ({ data }: MessageEvent<KataGoOut>) => data.type === 'ready' ? resolve() : reject(new Error('message' in data ? data.message : data.type));
          worker.onerror = (e) => reject(new Error(e.message || 'Engine worker failed'));
          worker.postMessage({ type: 'load', ...files } satisfies KataGoIn, [files.wasm, files.model]);
        });
      } catch (e) {
        worker.terminate();
        throw e;
      }
      worker.onmessage = null;
      worker.onerror = null;
      return worker;
    })().catch((e: unknown) => {
      this.worker = null; // Allow a retry after repair.
      throw e;
    });
    return this.worker;
  }

  /** Frees the engine's memory; the installed files stay. */
  stop() {
    this.worker?.then((w) => w.terminate(), () => undefined);
    this.worker = null;
  }

  async search(query: KataGoQuery, budgetMs: number, signal: AbortSignal): Promise<{ reply: KataGoReply; ms: number }> {
    const worker = await this.start();
    if (signal.aborted) throw aborted();
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const finish = () => {
        worker.removeEventListener('message', onMessage);
        worker.removeEventListener('error', onError);
        signal.removeEventListener('abort', onAbort);
      };
      const onMessage = ({ data }: MessageEvent<KataGoOut>) => {
        if (!('id' in data) || data.id !== id) return;
        finish();
        if (data.type === 'result') resolve(data);
        else reject(new Error(data.message));
      };
      const onError = (e: ErrorEvent) => {
        finish();
        this.stop();
        reject(new Error(e.message || 'Engine worker failed'));
      };
      const onAbort = () => {
        finish();
        worker.postMessage({ type: 'cancel', id } satisfies KataGoIn);
        reject(aborted());
      };
      worker.addEventListener('message', onMessage);
      worker.addEventListener('error', onError);
      signal.addEventListener('abort', onAbort);
      worker.postMessage({ type: 'search', id, query, budgetMs } satisfies KataGoIn);
    });
  }

  async chooseMove(req: MoveRequest, signal: AbortSignal): Promise<OpponentMove> {
    const plan = planFor(req.level, req.profile);
    const { visits, wideRootNoise, rootPolicyTemperature } = plan;
    const query = { ...positionQuery(req.config, req.actions), visits, wideRootNoise, rootPolicyTemperature };
    const { reply, ms } = await this.search(query, PROFILES[req.profile].ms, signal);
    return { move: selectMove(replay(req.config, req.actions), reply, plan), ms, visits: reply.visits ?? 0 };
  }

  async proposeDead({ config, actions }: { config: GameConfig; actions: readonly Action[] }, signal: AbortSignal): Promise<number[]> {
    // Judged as if play resumed, so the engine evaluates the position instead of a finished game.
    const query = { ...positionQuery(config, [...actions, { type: 'resume' }]), visits: 16, ownership: true };
    const { reply } = await this.search(query, 6_000, signal);
    return deadFromOwnership(replay(config, actions), reply.ownership ?? []);
  }
}

class LightweightOfflineProvider implements OpponentProvider {
  readonly id = 'light';
  readonly name = 'Go Sensei Light';
  readonly version = '1';

  /** A fresh worker per request: it is cheap, and terminating it is an immediate cancel. */
  private run(msg: LightIn, signal: AbortSignal): Promise<LightOut> {
    if (signal.aborted) return Promise.reject(aborted());
    const worker = new Worker(new URL('./light.worker.ts', import.meta.url), { type: 'module' });
    return new Promise<LightOut>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<LightOut>) => resolve(data);
      worker.onerror = (e) => reject(new Error(e.message || 'Engine worker failed'));
      signal.addEventListener('abort', () => reject(aborted()), { once: true });
      worker.postMessage(msg);
    }).finally(() => worker.terminate());
  }

  async chooseMove(req: MoveRequest, signal: AbortSignal): Promise<OpponentMove> {
    return this.run({ id: nextId++, task: 'move', config: req.config, actions: [...req.actions], level: req.level, budgetMs: PROFILES[req.profile].ms }, signal);
  }

  async proposeDead({ config, actions }: { config: GameConfig; actions: readonly Action[] }, signal: AbortSignal): Promise<number[]> {
    return (await this.run({ id: nextId++, task: 'dead', config, actions: [...actions, { type: 'resume' }], budgetMs: 3_000 }, signal)).dead;
  }
}

export const katago = new LocalKataGoProvider();
const light = new LightweightOfflineProvider();
export const providerFor = (id: EngineId): OpponentProvider => (id === 'katago' ? katago : light);
