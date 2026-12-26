import { cellOf, newGame, positionKey, type Color, type GameConfig, type GameState } from '../src/index.ts';

/** Builds a 9x9 state from a diagram (X black, O white, . empty); missing rows are empty. */
export function diagram(rows: string[], over: Partial<GameConfig> = {}, toPlay: Color = 'B'): GameState {
  const base = newGame({ size: 9, rules: 'chinese', komi: 7.5, handicap: 0, ...over });
  const board = base.board.slice();
  rows.forEach((row, y) => {
    [...row.replaceAll(' ', '')].forEach((ch, x) => {
      if (ch === 'X') board[y * base.config.size + x] = cellOf('B');
      if (ch === 'O') board[y * base.config.size + x] = cellOf('W');
    });
  });
  const key = positionKey(board);
  return { ...base, board, toPlay, positions: new Set([key]), situations: new Set([key + toPlay]) };
}
