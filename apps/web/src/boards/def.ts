import type { ComponentType } from 'react';
import type { BoardGame, Command, Outcome, Refusal, RoomView, Side } from '@go-sensei/board';
import type { GameId } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import type { Rooms } from '../rooms.ts';
import type { Options } from './options.ts';

export type Level = 1 | 2 | 3 | 4 | 5;
export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];
export type Look = 'classic' | 'wood' | 'modern';

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export interface BoardProps<S, M> {
  state: S;
  /** Number of moves so far; it changes with every new position. */
  moves: number;
  /** The side shown at the bottom. */
  bottom: Side;
  /** Whether the player at this device may move now. */
  active: boolean;
  /** Marks the squares where a move is legal. */
  legal: boolean;
  animate: boolean;
  onMove: (move: M) => void;
  options: Options;
  /** Explains why a tap did nothing. */
  onRefuse: (why: MessageKey) => void;
}

/** What the screens use of a worker, so an engine with its own protocol can stand in for one. */
export interface Opponent {
  onmessage: ((event: MessageEvent) => void) | null;
  onerror: ((event: ErrorEvent) => void) | null;
  postMessage(message: unknown): void;
  terminate(): void;
}

/** Everything the shared screens need to know about one two-player board game. S is a position and M a move. */
export interface BoardDef<S, M> {
  id: GameId;
  name: MessageKey;
  sides: readonly [MessageKey, MessageKey];
  /** Rules in short, one paragraph each. */
  rules: readonly MessageKey[];
  game: BoardGame<S, M>;
  rooms: Rooms<RoomView<M>, Command<M>, Refusal>;
  /** Starts the opponent in its own thread. */
  worker: () => Opponent;
  Board: ComponentType<BoardProps<S, M>>;
  /** A small piece of each side, drawn beside its name. */
  Piece: ComponentType<{ side: Side }>;
  /** The board looks different from each side, so it can be turned around. */
  turns?: true;
  /** A number beside each player's name, and in the result. */
  tally?: (state: S) => readonly [number, number];
  /** Something shown under the controls, such as the pieces taken so far. */
  Extra?: ComponentType<{ state: S; options: Options }>;
  /** Display choices only this game has. */
  toggles?: readonly { key: 'coords' | 'material'; label: MessageKey }[];
  /** The opponent's name if it is a known engine. */
  engine?: string;
  /** Calls the side to move may make besides moving a piece. */
  calls?: (state: S) => readonly { label: MessageKey; move: M }[];
  /** Short facts about the position, shown while a game is played. */
  facts: (state: S, t: Translate) => string;
  /** Something both players must notice, such as a skipped turn. */
  notice: (state: S, t: Translate) => string | null;
}

export type Finished = Outcome;
export interface Think<M> { id: number; moves: readonly M[]; level: Level }
export interface Thought<M> { id: number; move: M }
