/// <reference lib="webworker" />
import { LIGHT_PLAYOUTS, LightSearch, deadFromOwnership } from '@go-sensei/ai';
import { replay } from '@go-sensei/rules';
import type { LightIn, LightOut } from './protocol.ts';

declare const self: DedicatedWorkerGlobalScope;

self.onmessage = ({ data }: MessageEvent<LightIn>) => {
  const start = performance.now();
  const state = replay(data.config, data.actions);
  const search = new LightSearch(state);
  const target = data.task === 'move' ? LIGHT_PLAYOUTS[data.level] : 400;
  while (search.playouts < target && performance.now() - start < data.budgetMs) search.run(20);
  const mean = Array.from(search.ownership, (v) => v / search.playouts);
  self.postMessage({
    id: data.id, move: data.task === 'move' ? search.best() : 'pass', dead: deadFromOwnership(state, mean),
    visits: search.playouts, ms: performance.now() - start,
  } satisfies LightOut);
};
