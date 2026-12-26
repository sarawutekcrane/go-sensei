import type { KataGoQuery, KataGoReply, Level } from '@go-sensei/ai';
import type { Action, GameConfig } from '@go-sensei/rules';

export type KataGoIn =
  | { type: 'load'; wasm: ArrayBuffer; model: ArrayBuffer }
  | { type: 'search'; id: number; query: KataGoQuery; budgetMs: number }
  | { type: 'cancel'; id: number };
export type KataGoOut =
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'result'; id: number; reply: KataGoReply; ms: number }
  | { type: 'error'; id: number; message: string };

export type LightIn = { id: number; config: GameConfig; actions: Action[]; budgetMs: number } & ({ task: 'move'; level: Level } | { task: 'dead' });
export type LightOut = { id: number; move: { x: number; y: number } | 'pass'; dead: number[]; visits: number; ms: number };
