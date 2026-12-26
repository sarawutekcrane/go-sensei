import type { Table } from '@go-sensei/cards';
import type { GameId } from '../games.ts';
import { createStore } from '../store.ts';

/** A table on this device: one person and computer players. */
export interface TableRecord {
  v: 1;
  id: string;
  game: GameId;
  createdAt: number;
  updatedAt: number;
  table: Table<unknown, unknown>;
}

/** Kept apart from the board games and from Go, so none can harm another. */
export const tableGames = createStore<TableRecord>('einsun-tables', 'einsun-tables-pending');
