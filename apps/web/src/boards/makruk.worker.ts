import { makruk } from '@go-sensei/makruk';
import { chooseMove } from '@go-sensei/makruk/ai';
import { serveAi } from './worker.ts';

serveAi(makruk, (states, level) => chooseMove(states.at(-1)!, level));
