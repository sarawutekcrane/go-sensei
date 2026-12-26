import type { EngineId, Level } from '@go-sensei/ai';
import type { PositionNote } from '@go-sensei/coach';
import type { Action, Clock, Color, GameConfig, Marks } from '@go-sensei/rules';
import { createStore } from './store.ts';

export type GameResult =
  | { kind: 'score'; winner: Color | null; margin: number; marks: Marks }
  | { kind: 'resign'; winner: Color }
  | { kind: 'time'; winner: Color }
  | { kind: 'left'; winner: Color }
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

const store = createStore<GameRecord>('go-sensei', 'go-sensei-pending');
export const saveGame = store.save;
export const loadGame = store.load;
export const deleteGame = store.remove;
export const listGames = store.list;

export function createGame(config: GameConfig, ai?: Opponent): GameRecord {
  const now = Date.now();
  return { v: 1, id: crypto.randomUUID(), mode: ai ? 'ai' : 'local', ...(ai && { ai }), createdAt: now, updatedAt: now, config, actions: [], result: null };
}
