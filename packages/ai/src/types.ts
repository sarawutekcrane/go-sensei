import type { Action, GameConfig, Point } from '@go-sensei/rules';

export type Level = 1 | 2 | 3 | 4 | 5;
export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];

/** How much work the device may do per move. Independent of the opponent's level. */
export type Profile = 'lite' | 'balanced' | 'strong';

export type EngineId = 'katago' | 'light';

export interface MoveRequest {
  config: GameConfig;
  actions: readonly Action[];
  level: Level;
  profile: Profile;
}

/**
 * What an opponent returns: its move and how long it worked. It deliberately carries no win rate, score or
 * candidate list: the opponent never gives advice. The coach is separate, in packages/coach.
 */
export interface OpponentMove {
  move: Point | 'pass';
  ms: number;
  visits: number;
}

export interface OpponentProvider {
  readonly id: EngineId;
  readonly name: string;
  readonly version: string;
  /** Rejects with an AbortError if the signal fires; a stale move is never returned. */
  chooseMove(req: MoveRequest, signal: AbortSignal): Promise<OpponentMove>;
  /** Stones the engine considers dead at the end of the game, as a proposal for the players to check. */
  proposeDead(req: Pick<MoveRequest, 'config' | 'actions'>, signal: AbortSignal): Promise<number[]>;
}
