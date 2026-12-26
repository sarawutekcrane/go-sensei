import { positions } from '@go-sensei/board';
import { describe, expect, it } from 'vitest';
import { chooseMove } from '../src/ai.ts';
import { COUNT, STOP, legalMoves, makruk, mayCount, type Position } from '../src/index.ts';
import { Board } from '../src/pieces.ts';

const at = (name: string) => 'abcdefgh'.indexOf(name[0]!) + (8 - Number(name[1])) * 8;
/** K khun, M met, S khon, N ma, R ruea, P bia, F promoted bia; capitals are side 0. */
const place = (pieces: string, turn: 0 | 1 = 0): Position => {
  const cells = Array<number>(64).fill(0);
  for (const p of pieces.split(' ')) cells[at(p.slice(1))] = ' KMSNRPF'.indexOf(p[0]!.toUpperCase()) + (p[0]! > 'Z' ? 8 : 0);
  return { ...makruk.start(), cells, turn };
};
const play = (p: Position, ...moves: string[]) => moves.reduce((s, m) => makruk.play(s, [at(m.slice(0, 2)), at(m.slice(2))])!, p);
const to = (p: Position, from: string) => legalMoves(p).filter((m) => m[0] === at(from)).map((m) => `${'abcdefgh'[m[1] % 8]}${8 - (m[1] >> 3)}`).sort().join(' ');

describe('Makruk', () => {
  it('sets up with each Met on the right of its Khun', () => {
    const { cells } = makruk.start();
    expect([cells[at('d1')], cells[at('e1')], cells[at('e8')], cells[at('d8')]]).toEqual([1, 2, 9, 10]);
    expect(cells.filter(Boolean)).toHaveLength(32);
  });

  // The same numbers as Fairy-Stockfish's own test for Makruk.
  it('finds as many positions as Fairy-Stockfish', () => {
    const board = new Board(makruk.start().cells);
    const count = (side: 0 | 1, depth: number): number => board.legal(side).reduce((n, m) => {
      if (depth === 1) return n + 1;
      const piece = board.do(m);
      const below = count(side === 0 ? 1 : 0, depth - 1);
      board.undo(m, piece);
      return n + below;
    }, 0);
    expect([1, 2, 3].map((d) => count(0, d))).toEqual([23, 529, 12012]);
  });

  it('moves each piece the Thai way', () => {
    expect(to(place('Ka1 kh8 Sd4'), 'd4')).toBe('c3 c5 d5 e3 e5');
    expect(to(place('Ka1 kh8 Md4'), 'd4')).toBe('c3 c5 e3 e5');
    expect(to(place('Ka1 kh8 Fd6'), 'd6')).toBe('c5 c7 e5 e7');
    expect(to(place('Ka1 kh8 Pd4 pe5'), 'd4')).toBe('d5 e5');
    expect(to(place('Ka1 kh8 Rd4 pd6'), 'd4')).toBe('a4 b4 c4 d1 d2 d3 d5 d6 e4 f4 g4 h4');
  });

  it('promotes a Bia on the sixth row at once', () => {
    expect(play(place('Ka1 kh8 Pd5'), 'd5d6').cells[at('d6')]).toBe(7);
    expect(play(place('Ka1 kh8 pd4', 1), 'd4d3').cells[at('d3')]).toBe(15);
  });

  it('does not leave the Khun in check; mate wins and a stalemate is a draw', () => {
    expect(to(place('Ka1 Ra2 ra8 kh8'), 'a2')).toBe('a3 a4 a5 a6 a7 a8');
    const mate = play(place('Kf7 Ra2 kh8 pa5'), 'a2h2');
    expect([mate.check, mate.over]).toEqual([true, { winner: 0, reason: 'mate' }]);
    expect(play(place('Kf6 Mg6 kh8 pa5'), 'f6f7').over?.reason).toBeUndefined(); // The Bia can still move.
    expect(play(place('Kf6 Mg6 kh8'), 'f6f7').over).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('counts by pieces once a side has only its Khun and no Bia is left', () => {
    // Four pieces are left, so the count goes on with 5, up to 16 against one Ruea.
    let p = play(place('Kd4 Ra1 Mc2 kh7 mh1'), 'a1h1');
    expect(p.count).toEqual({ kind: 'piece', by: 1, n: 4, limit: 16 });
    p = play(p, 'h7g7');
    expect(p.count!.n).toBe(5);
    p = play({ ...p, count: { ...p.count!, n: 15 } }, 'h1g1', 'g7f7');
    expect([p.count!.n, p.over]).toEqual([16, null]);
    expect(play(p, 'g1g2').over).toEqual({ winner: null, reason: 'counted' });
    expect(play(place('Kd4 Pa2 kh7 mh1 Rg1'), 'g1h1').count).toBeNull(); // A Bia is left.
  });

  it('takes the limit from the strongest pieces', () => {
    const limit = (white: string) => play(place(`Kd4 ${white} kh7 mh1 Mg2`), 'g2h1').count!.limit;
    expect(['Ra1 Rb1', 'Ra1 Sb1 Sc1', 'Sb1 Sc1 Na1', 'Sb1 Na1 Nc1', 'Na1 Nc1', 'Na1', 'Fa6'].map(limit)).toEqual([8, 16, 22, 44, 32, 64, 64]);
  });

  it('lets the weaker side start and stop the board count', () => {
    const p = place('Kd4 Ra1 Sc1 kh7 rg8', 1);
    expect(mayCount(p)).toBe(true);
    expect(makruk.play(place('Kd4 Ra1 Sc1 kh7 rg8'), COUNT)).toBeNull(); // The stronger side may not.
    expect(makruk.play(place('Kd4 Ra1 Sc1 kh7 rg8 pa4', 1), COUNT)).toBeNull();
    const counting = makruk.play(p, COUNT)!;
    expect(counting.turn).toBe(1);
    const next = play(counting, 'g8g7');
    expect(next.count).toEqual({ kind: 'board', by: 1, n: 1, limit: 64 });
    expect(makruk.play(next, STOP)).toBeNull(); // Not on the other side's turn.
    expect(makruk.play(play(next, 'a1a2'), STOP)!.count).toBeNull();
    expect(play({ ...next, count: { ...next.count!, n: 64 } }, 'a1a2').over?.reason).toBe('counted');
    // Losing the last piece turns it into the count by pieces.
    expect(play({ ...place('Kd4 Ra7 Sc1 kh8 rg7'), count: next.count }, 'a7g7').count).toEqual({ kind: 'piece', by: 1, n: 4, limit: 16 });
    // A mate given while counting is only a draw.
    const own = { ...place('Kf7 Ra2 kh8 sb5 nb1'), count: { kind: 'board', by: 0, n: 3, limit: 64 } as const };
    expect(play(own, 'a2h2').over).toEqual({ winner: null, reason: 'mate-counting' });
  });

  it('is drawn when two Khun are left, and at the third repetition', () => {
    expect(play(place('Kd4 kh8 mc5'), 'd4c5').over).toEqual({ winner: null, reason: 'bare' });
    let p = makruk.start();
    p = play(p, 'b1d2', 'b8d7', 'd2b1', 'd7b8', 'b1d2', 'b8d7', 'd2b1', 'd7b8', 'b1d2');
    expect(p.over).toEqual({ winner: null, reason: 'repetition' });
  });

  it('refuses nonsense from the network', () => {
    for (const v of [null, 5, [], [1], [66], [1, 64], [1, 1.5], ['a', 'b'], [1, 2, 3]]) expect(makruk.readMove(v)).toBeNull();
    expect(makruk.readMove([64])).toEqual([64]);
  });

  it('the AI plays whole legal games, counts when it is behind, and takes a mate', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const moves = [];
    let p = makruk.start();
    while (!p.over && moves.length < 500) {
      const m = chooseMove(p, p.turn === 0 ? 2 : 1, random);
      moves.push(m);
      p = makruk.play(p, m)!;
      expect(p).not.toBeNull();
    }
    expect(positions(makruk, moves)).toHaveLength(moves.length + 1);
    expect(chooseMove(place('Kd4 Ra1 Sc1 kh7 ng8', 1), 5)).toEqual(COUNT);
    const mate = place('Kf7 Ra2 kh8 pa5');
    expect(makruk.play(mate, chooseMove(mate, 5))!.over?.winner).toBe(0);
  });
});
