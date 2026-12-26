import type { MessageKey } from './messages.ts';

export type GameId = 'go' | 'othello' | 'checkers' | 'makruk' | 'chess' | 'poker' | 'dummy';

/** A game is `open` once it is finished and tested. The others are listed as in development. */
export interface GameInfo { id: GameId; name: MessageKey; about: MessageKey; open: boolean }

/** In the order the owner approved. */
export const GAMES: readonly GameInfo[] = [
  { id: 'go', name: 'goGame', about: 'aboutGo', open: true },
  { id: 'othello', name: 'othelloGame', about: 'aboutOthello', open: true },
  { id: 'checkers', name: 'checkersGame', about: 'aboutCheckers', open: true },
  { id: 'makruk', name: 'makrukGame', about: 'aboutMakruk', open: true },
  { id: 'chess', name: 'chessGame', about: 'aboutChess', open: true },
  { id: 'poker', name: 'pokerGame', about: 'aboutPoker', open: true },
  { id: 'dummy', name: 'dummyGame', about: 'aboutDummy', open: true },
];

/** Games with ranked play and a leaderboard. The server has the same list. */
export const RATED: readonly GameId[] = ['go', 'othello', 'checkers', 'makruk', 'chess'];
