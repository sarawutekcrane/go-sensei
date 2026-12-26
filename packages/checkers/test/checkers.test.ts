import { positions } from '@go-sensei/board';
import { describe, expect, it } from 'vitest';
import { chooseMove } from '../src/ai.ts';
import { checkers, legalMoves, ownerOf, type Position } from '../src/index.ts';

/** a1 is the bottom left corner as side 0 sees it. m/k are men and kings of side 0, M/K of side 1. */
const at = (name: string) => 'abcdefgh'.indexOf(name[0]!) + (8 - Number(name[1])) * 8;
const place = (pieces: string, turn: 0 | 1 = 0): Position => {
  const cells = Array<number>(64).fill(0);
  for (const p of pieces.split(' ')) cells[at(p.slice(1))] = { m: 1, M: 2, k: 3, K: 4 }[p[0] as 'm']!;
  return { ...checkers.start(), cells, turn };
};
const name = (n: number) => `${'abcdefgh'[n % 8]}${8 - (n >> 3)}`;
const paths = (p: Position) => legalMoves(p).map((m) => m.path.map(name).join('-')).sort();
const play = (p: Position, path: string) => checkers.play(p, path.split('-').map(at));

describe('Thai checkers', () => {
  it('starts with eight men on the two dark back rows, and the light side moves first', () => {
    const s = checkers.start();
    expect([s.cells.filter((c) => c === 1).length, s.cells.filter((c) => c === 2).length, s.turn]).toEqual([8, 8, 0]);
    expect(s.cells[at('a1')]).toBe(1);
    expect(s.cells[at('h8')]).toBe(2);
    expect(paths(s)).toEqual(['b2-a3', 'b2-c3', 'd2-c3', 'd2-e3', 'f2-e3', 'f2-g3', 'h2-g3']);
  });

  it('men step and capture only forwards, and a capture is compulsory', () => {
    expect(paths(place('mc3 Mg7'))).toEqual(['c3-b4', 'c3-d4']);
    expect(paths(place('mc3 md2 Md4'))).toEqual(['c3-e5']);
    expect(paths(place('me5 Md4 Mh8'))).toEqual(['e5-d6', 'e5-f6']); // No capture backwards.
    expect(paths(place('Mc3 mb2 mg1', 1))).toEqual(['c3-a1']);
  });

  it('a capture goes on to its end by any chosen way, not only the longest', () => {
    const p = place('mc1 Md2 Md4 Mf4 Mh8');
    expect(paths(p)).toEqual(['c1-e3-c5', 'c1-e3-g5']);
    expect(paths(place('mc1 mg1 Md2 Mf4 Mf2 Mh8'))).toEqual(['c1-e3-g5', 'g1-e3-g5']);
    expect(play(p, 'c1-e3')).toBeNull();
    expect(play(p, 'c1-e3-c5')!.cells.filter((c) => c === 2).length).toBe(2);
  });

  it('a man becomes a king on the last row and its turn ends there', () => {
    const after = play(place('mc5 Md6 Mf6 Mf8 Mh2'), 'c5-e7')!; // From e7 it must go on over f8? No: f8 is the last row.
    expect(after.cells[at('e7')]).toBe(1);
    const crowned = play(place('md6 Me7 Mg7 Mb4'), 'd6-f8')!;
    expect(crowned.cells[at('f8')]).toBe(3);
    expect(crowned.turn).toBe(1); // A king would capture g7 next, but the move is over.
    expect(crowned.cells[at('g7')]).toBe(2);
  });

  it('a king flies, stops right behind what it takes, and may turn back over the emptied square', () => {
    expect(paths(place('ka1 Mh2'))).toEqual(['a1-b2', 'a1-c3', 'a1-d4', 'a1-e5', 'a1-f6', 'a1-g7', 'a1-h8']);
    expect(paths(place('ka1 Me5 Mh2'))).toEqual(['a1-f6']);
    expect(paths(place('ka1 Me5 Mf6'))).toHaveLength(3); // Two pieces in a row block the way.
    expect(paths(place('kd4 Mf6 Mb2'))).toEqual(['d4-a1-g7', 'd4-g7-a1']);
    // After taking c3 the king on b2 turns round, passes c3 and takes e5.
    expect(paths(place('kd4 Mc3 Me5'))).toEqual(['d4-b2-f6', 'd4-f6-b2']);
  });

  it('losing means having no pieces or no move', () => {
    expect(play(place('mc3 Md4'), 'c3-e5')!.over).toEqual({ winner: 0, reason: 'no-pieces' });
    expect(play(place('ma1 mg3 mf2 Mh4'), 'a1-b2')!.over).toEqual({ winner: 0, reason: 'no-move' });
    expect(play(place('ma1 mg3 Mh4'), 'a1-b2')!.over).toBeNull();
  });

  it('is drawn by the third repetition, and after 40 quiet moves each', () => {
    let p = place('kc1 Kf8');
    for (const m of ['c1-d2', 'f8-e7', 'd2-c1', 'e7-f8', 'c1-d2', 'f8-e7', 'd2-c1', 'e7-f8', 'c1-d2']) {
      expect(p.over).toBeNull();
      p = play(p, m)!;
    }
    expect(p.over).toEqual({ winner: null, reason: 'repetition' });
    expect(play({ ...place('kc1 Kf8'), quiet: 79 }, 'c1-d2')!.over).toEqual({ winner: null, reason: 'quiet' });
  });

  it('refuses nonsense from the network', () => {
    for (const v of [null, 5, [], [1], [1, 64], [1, 1.5], ['a', 'b'], Array(21).fill(1)]) expect(checkers.readMove(v)).toBeNull();
  });

  it('the AI always plays legal moves and takes a win in reach', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const moves = [];
    let p = checkers.start();
    while (!p.over && moves.length < 200) {
      const m = chooseMove(p, p.turn === 0 ? 3 : 1, random);
      moves.push(m);
      p = checkers.play(p, m)!;
    }
    expect(positions(checkers, moves)).toHaveLength(moves.length + 1);
    expect(p.cells.some((c) => ownerOf(c) === 0)).toBe(true);
    expect(checkers.play(place('mc3 Md4 mh4'), chooseMove(place('mc3 Md4 mh4'), 5))!.over?.winner).toBe(0);
  });
});
