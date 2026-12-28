import { CLAIM, chess, claim, fromUci, legalMoves, toUci, type Move } from '@go-sensei/chess';
import { positions } from '@go-sensei/board';
import type { Level } from '../play-options.tsx';
import type { Opponent, Think, Thought } from './def.ts';

/** Stockfish 19 with its small network, for one thread. Served unchanged; see THIRD_PARTY_NOTICES.md. */
const ENGINE = `${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`;
const NETWORK = `${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.wasm`;

/** Stockfish's own strength setting (0 to 20), how far it looks, and the chance of a random move. */
const PLANS: Record<Level, { skill: number; go: string; slip: number }> = {
  1: { skill: 0, go: 'depth 1', slip: 0.3 },
  2: { skill: 0, go: 'depth 2', slip: 0.15 },
  3: { skill: 3, go: 'depth 4 movetime 1000', slip: 0.04 },
  4: { skill: 10, go: 'depth 8 movetime 1200', slip: 0 },
  5: { skill: 20, go: 'movetime 1500', slip: 0 },
};

/** Speaks the UCI protocol with the engine, which runs in its own thread, and answers like the other games' workers. */
export class Stockfish implements Opponent {
  onmessage: Opponent['onmessage'] = null;
  onerror: Opponent['onerror'] = null;
  private engine = new Worker(`${ENGINE}#${NETWORK}`);
  private id = 0;

  constructor() {
    this.engine.onmessage = ({ data }: MessageEvent<unknown>) => {
      const best = typeof data === 'string' ? /^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(data)?.[1] : null;
      if (best) this.answer(this.id, fromUci(best));
    };
    this.engine.onerror = (e) => this.onerror?.(e);
    this.engine.postMessage('uci');
    this.engine.postMessage('setoption name Hash value 16');
  }

  private answer(id: number, move: Move) {
    this.onmessage?.({ data: { id, move } satisfies Thought<Move> } as MessageEvent);
  }

  postMessage({ id, moves, level }: Think<Move>) {
    this.id = id;
    const plan = PLANS[level];
    const state = positions(chess, moves).at(-1)!;
    const legal = legalMoves(state);
    // Stockfish never claims a draw itself, so a side with fewer pieces does it here.
    const count = (side: 0 | 1) => state.cells.filter((c) => c !== 0 && (c > 8) === (side === 1)).length;
    const own = claim(state) && count(state.turn) < count(state.turn === 0 ? 1 : 0) ? CLAIM : Math.random() < plan.slip ? legal[Math.floor(Math.random() * legal.length)]! : null;
    if (own) return void setTimeout(() => this.answer(id, own));
    this.engine.postMessage(`setoption name Skill Level value ${plan.skill}`);
    this.engine.postMessage(`position startpos${moves.length > 0 ? ` moves ${moves.map(toUci).join(' ')}` : ''}`);
    this.engine.postMessage(`go ${plan.go}`);
  }

  terminate() {
    this.engine.terminate();
  }
}
