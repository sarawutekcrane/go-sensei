import { PROFILES, deadFromOwnership, planFor, positionQuery, selectMove, type EngineId, type KataGoQuery, type KataGoReply, type MoveRequest, type OpponentMove, type OpponentProvider } from '@go-sensei/ai';
import { replay, type Action, type GameConfig } from '@go-sensei/rules';
import { KATAGO } from './engine-manifest.ts';
import { loadEngine } from './engine-store.ts';
import type { KataGoIn, KataGoOut, LightIn, LightOut } from './protocol.ts';

const aborted = () => new DOMException('Cancelled', 'AbortError');
let nextId = 1;

/** Whether KataGo can play yet. `loading` carries the share of its files that is here. */
export type EngineState = { phase: 'idle' | 'starting' | 'ready' | 'failed' } | { phase: 'loading'; share: number };

class LocalKataGoProvider implements OpponentProvider {
  readonly id = 'katago';
  readonly name = KATAGO.name;
  readonly version = KATAGO.version;
  private worker: Promise<Worker> | null = null;
  state: EngineState = { phase: 'idle' };
  private listeners = new Set<() => void>();

  readonly watch = (changed: () => void) => {
    this.listeners.add(changed);
    return () => void this.listeners.delete(changed);
  };

  private report(state: EngineState) {
    this.state = state;
    this.listeners.forEach((l) => l());
  }

  /** Loads the engine ahead of its first move. A failure shows in `state`; the next move tries again. */
  prepare() {
    this.start().catch(() => undefined);
  }

  private start(): Promise<Worker> {
    if (this.worker) return this.worker;
    // A load that was stopped meanwhile no longer says anything about the engine.
    const report = (state: EngineState) => { if (this.worker === mine) this.report(state); };
    const mine: Promise<Worker> = (async () => {
      await Promise.resolve();
      let percent = -1;
      const files = await loadEngine((share) => {
        if (Math.floor(share * 100) === percent) return;
        percent = Math.floor(share * 100);
        report({ phase: 'loading', share });
      });
      report({ phase: 'starting' });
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
      report({ phase: 'ready' });
      return worker;
    })();
    this.worker = mine;
    this.report({ phase: 'loading', share: 0 });
    mine.catch(() => {
      if (this.worker !== mine) return;
      this.worker = null; // The next move, or the player, tries again.
      this.report({ phase: 'failed' });
    });
    return mine;
  }

  /** Frees the engine's memory; its files stay on the device. */
  stop() {
    this.worker?.then((w) => w.terminate(), () => undefined);
    this.worker = null;
    this.report({ phase: 'idle' });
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

/** Takes over on a device where KataGo cannot run. */
class LightweightProvider implements OpponentProvider {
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
const light = new LightweightProvider();
export const providerFor = (id: EngineId): OpponentProvider => (id === 'katago' ? katago : light);
