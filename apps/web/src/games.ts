import { PREVIEW } from './env.ts';
import type { MessageKey } from './messages.ts';

export type GameId = 'go' | 'othello' | 'checkers' | 'makruk' | 'chess' | 'poker' | 'dummy';

/**
 * Whether players of the real site can open the game. A game becomes `true` only after the owner approves its first
 * release; until then only the preview build contains it. Written out here so the build drops the code of closed games.
 */
export const OTHELLO_OPEN = PREVIEW;

export interface GameInfo { id: GameId; name: MessageKey; about: MessageKey; open: boolean }

/** In the order the owner approved. */
export const GAMES: readonly GameInfo[] = [
  { id: 'go', name: 'goGame', about: 'aboutGo', open: true },
  { id: 'othello', name: 'othelloGame', about: 'aboutOthello', open: OTHELLO_OPEN },
  { id: 'checkers', name: 'checkersGame', about: 'aboutCheckers', open: false },
  { id: 'makruk', name: 'makrukGame', about: 'aboutMakruk', open: false },
  { id: 'chess', name: 'chessGame', about: 'aboutChess', open: false },
  { id: 'poker', name: 'pokerGame', about: 'aboutPoker', open: false },
  { id: 'dummy', name: 'dummyGame', about: 'aboutDummy', open: false },
];
