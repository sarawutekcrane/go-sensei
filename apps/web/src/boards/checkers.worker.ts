import { checkers } from '@go-sensei/checkers';
import { chooseMove } from '@go-sensei/checkers/ai';
import { serveAi } from './worker.ts';

serveAi(checkers, (states, level) => chooseMove(states.at(-1)!, level));
