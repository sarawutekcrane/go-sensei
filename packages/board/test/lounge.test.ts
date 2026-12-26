import { describe, expect, it } from 'vitest';
import { pairUp, type Seeker } from '../src/index.ts';

const seeker = (id: string, more: Partial<Seeker> = {}): Seeker => ({ id, user: id, game: 'othello', mode: 'random', rating: 1200, since: 0, ...more });
const names = (list: Seeker[], now = 0) => pairUp(list, now).map((p) => p.map((s) => s.id).join(''));

describe('matchmaking', () => {
  it('pairs only the same game, the same kind and different people', () => {
    expect(names([seeker('a'), seeker('b')])).toEqual(['ab']);
    expect(names([seeker('a'), seeker('b', { game: 'chess' })])).toEqual([]);
    expect(names([seeker('a', { mode: 'ranked' }), seeker('b')])).toEqual([]);
    expect(names([seeker('a'), seeker('b', { user: 'a' })])).toEqual([]);
    expect(names([seeker('a', { user: null }), seeker('b', { user: null })])).toEqual(['ab']);
  });
  it('prefers the closest rating and accepts a wider gap the longer someone waits', () => {
    const far = [seeker('a', { mode: 'ranked' }), seeker('b', { mode: 'ranked', rating: 1500 })];
    expect(names(far)).toEqual([]);
    expect(names(far, 20_000)).toEqual(['ab']);
    expect(names([seeker('a', { mode: 'skill' }), seeker('b', { rating: 2400 })], 59_000)).toEqual([]);
    expect(names([seeker('a', { mode: 'skill' }), seeker('b', { rating: 2400 })], 60_000)).toEqual(['ab']);
    expect(names([seeker('a'), seeker('b', { rating: 1350 }), seeker('c', { rating: 1210 })])).toEqual(['ac']);
  });
});
