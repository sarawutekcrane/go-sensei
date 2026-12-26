import { useCallback, useEffect, useState } from 'react';
import { ONLINE_URL } from '../env.ts';
import type { GameId } from '../games.ts';
import { memberToken } from './auth.ts';

export interface Player { id: string; name: string; avatar: string; photo: string | null }
export interface Tally { game: GameId; kind: 'ranked' | 'casual' | 'ai'; wins: number; losses: number; draws: number }
/** Hands at card tables: with people only, with computer players among them, or against the AI on a device. */
export interface CardTally { game: GameId; kind: 'casual' | 'mixed'; hands: number; wins: number; draws: number; gain: number }
export interface Profile extends Player { cards: CardTally[] | null; ratings: { game: GameId; rating: number; played: number }[]; stats: Tally[] | null }
export interface Me extends Profile { hasPhoto: boolean; open: boolean; /** May open the administration page. */ owner: boolean }
export interface Friend extends Player { state: 'friend' | 'asked' | 'asking' | 'blocked' }
export interface Match { id: string; game: GameId; kind: 'ranked' | 'casual'; won: boolean | null; reason: string; seconds: number; ended: number; change: number | null; rival: string | null }

export interface Sitting extends CardTally { id: string; seconds: number; ended: number }

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Status ${status}`);
    this.status = status;
  }
}

/** One request to the members' part of the server, signed in when possible. */
export async function api<T>(method: 'GET' | 'PUT' | 'POST' | 'DELETE', path: string, body?: object): Promise<T> {
  const token = await memberToken();
  const r = await fetch(`${ONLINE_URL}/${path}`, {
    method, headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new ApiError(r.status);
  return r.json();
}

/** Reads something from the server. `again` reads it once more; the old answer stays visible meanwhile. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const again = useCallback(() => {
    if (path === null) return;
    api<T>('GET', path).then((d) => { setData(d); setFailed(false); }, () => setFailed(true));
  }, [path]);
  useEffect(() => {
    setData(null);
    again();
  }, [again]);
  return { data, failed, again };
}
