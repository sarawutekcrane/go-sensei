import type { ComponentType } from 'react';
import type { Card, CardGame, TableCommand, TableRefusal, TableView } from '@go-sensei/cards';
import type { GameId } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import type { Rooms } from '../rooms.ts';
import type { TableOptions } from './options.ts';

export interface TableProps<O, A, V> {
  view: TableView<V, O>;
  /** What to call the person or computer player in a chair. */
  name: (seat: number) => string;
  options: TableOptions<O>;
  /** When the view arrived, by this device's clock. */
  at: number;
  /** Null while an action cannot be sent. */
  act: ((action: A) => void) | null;
  /** Cards the player has marked in the hand. */
  picked: readonly Card[];
  pick: (cards: readonly Card[]) => void;
}

/** Words of the shared screens that do not fit every game. */
export type Word = 'handNo' | 'start' | 'dealNext' | 'leavingSoon' | 'playedForYou' | 'confirmStandUp' | 'seatsBetween' | 'waitingNext' | 'tablesAbout' | 'waitingHost' | 'moveRefused' | 'leavingNow' | 'inviteTableHelp';

/** One card game for the shared table screens. The rules see every card; these screens get only what one seat may see. */
export interface TableDef<H, O, A, V> {
  id: GameId;
  name: MessageKey;
  rules: readonly MessageKey[];
  /** More help under the rules. */
  Help?: ComponentType;
  game: CardGame<H, O, A, V>;
  first: O;
  /** How many seats a new table has at first. */
  places: number;
  rooms: Rooms<TableView<V, O>, TableCommand<A>, TableRefusal>;
  /** Chooses the options of a new table. */
  OptionsForm: ComponentType<{ value: O; onChange: (o: O) => void; places: number }>;
  /** What a next hand needs, if that is more than two players. */
  needs?: MessageKey;
  /** The options in one line. */
  summary: (o: O, t: (key: MessageKey, vars?: Record<string, string | number>) => string) => string;
  /** The table itself, and what the player can do below it during a hand. */
  Felt: ComponentType<TableProps<O, A, V>>;
  Controls: ComponentType<TableProps<O, A, V>>;
  Result: ComponentType<TableProps<O, A, V>>;
  /** Display choices that only this game has. */
  toggles?: readonly { key: 'rank' | 'count' | 'voice'; label: MessageKey }[];
  /** What belongs to the toggles, below them. */
  AfterToggles?: ComponentType;
  words?: Partial<Record<Word, MessageKey>>;
  /** What a seat's score is called, where it is not chips or points. */
  score?: MessageKey;
  /** Computer players without levels, and no time limit for an action. */
  plain?: true;
  /** Whether it is this seat's turn, and whether it did well in the finished hand. */
  turnOf: (hand: V) => number | null;
  /** Whether this seat may act now, where that is not the same as having the turn. */
  mayAct?: (hand: V) => boolean;
  /** The dealer of this hand, in games where the host may name the next one. */
  dealerOf?: (hand: V) => number;
  won: (hand: V, seat: number) => boolean;
  /** Milliseconds from the end of a hand to the winner's sound, where something else is still heard. */
  winAfter?: number;
}
