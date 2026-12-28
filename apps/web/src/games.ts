import type { MessageKey } from './messages.ts';

export type GameId = 'go' | 'othello' | 'checkers' | 'makruk' | 'chess' | 'poker' | 'dummy' | 'pokdeng' | 'bingo';

/** A game is `open` once it is finished and tested. The others are listed as in development. */
export interface GameInfo { id: GameId; name: MessageKey; open: boolean }

/** In the order the owner approved. */
export const GAMES: readonly GameInfo[] = [
  { id: 'go', name: 'goGame', open: true },
  { id: 'othello', name: 'othelloGame', open: true },
  { id: 'checkers', name: 'checkersGame', open: true },
  { id: 'makruk', name: 'makrukGame', open: true },
  { id: 'chess', name: 'chessGame', open: true },
  { id: 'poker', name: 'pokerGame', open: true },
  { id: 'dummy', name: 'dummyGame', open: true },
  { id: 'pokdeng', name: 'pokdengGame', open: true },
  { id: 'bingo', name: 'bingoGame', open: true },
];

/** Games with ranked play and a leaderboard. The server has the same list. */
export const RATED: readonly GameId[] = ['go', 'othello', 'checkers', 'makruk', 'chess'];
