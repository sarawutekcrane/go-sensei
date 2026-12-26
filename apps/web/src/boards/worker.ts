import { positions, type BoardGame } from '@go-sensei/board';
import type { Think, Thought } from './def.ts';

/** Runs a game's AI in a worker: it answers each request with one move. */
export function serveAi<S, M>(game: BoardGame<S, M>, choose: (states: readonly S[], level: Think<M>['level'], moves: readonly M[]) => M | Promise<M>) {
  self.onmessage = async ({ data }: MessageEvent<Think<M>>) => {
    const move = await choose(positions(game, data.moves), data.level, data.moves);
    self.postMessage({ id: data.id, move } satisfies Thought<M>);
  };
}
