import { othello } from '@go-sensei/othello';
import { chooseMove } from '@go-sensei/othello/ai';
import { serveAi } from './worker.ts';

serveAi(othello, (states, level) => {
  const { cells, turn } = states.at(-1)!;
  return chooseMove(cells, turn, level);
});
