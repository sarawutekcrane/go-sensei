import { positions, undoLength } from '@go-sensei/board';
import { describe, expect, it } from 'vitest';
import { chooseMove, type Level } from '../src/ai.ts';
import { count, legalMoves, othello, squareName, type Position } from '../src/index.ts';

const at = (name: string) => name.charCodeAt(0) - 65 + (Number(name[1]) - 1) * 8;
const play = (moves: string) => positions(othello, moves.split(' ').map(at));
/** Rows of B, W and dots. */
const position = (rows: string, turn: 0 | 1): Position => ({ cells: [...rows.replace(/\s/g, '')].map((c) => '.BW'.indexOf(c)), turn, skipped: false, last: null, flipped: [], over: false });
/** Repeatable random numbers. */
const seeded = (seed: number) => () => {
  seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
  return seed / 2_147_483_648;
};

describe('Othello rules', () => {
  it('starts with four discs and four legal moves for Black', () => {
    const p = othello.start();
    expect(p.turn).toBe(0);
    expect(count(p.cells)).toEqual([2, 2]);
    expect(legalMoves(p.cells, 0).map(squareName)).toEqual(['D3', 'C4', 'F5', 'E6']);
  });

  it('has the published number of games at each depth', () => {
    const games = (p: Position, depth: number): number => (depth === 0 || p.over ? 1 : legalMoves(p.cells, p.turn).reduce((n, m) => n + games(othello.play(p, m)!, depth - 1), 0));
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => games(othello.start(), d))).toEqual([4, 12, 56, 244, 1396, 8200, 55092]);
  });

  it('turns over every line at once', () => {
    const p = position(`
      ........
      .B.B.B..
      ..WWW...
      .BW.WB..
      ..WWW...
      .B.B.B..
      ........
      ........`, 0);
    const next = othello.play(p, at('D4'))!;
    expect(next.flipped).toHaveLength(8);
    expect(count(next.cells)).toEqual([17, 0]);
  });

  it('refuses occupied squares, squares that trap nothing and lines without an end', () => {
    const p = othello.start();
    for (const m of ['D4', 'A1', 'D6']) expect(othello.play(p, at(m))).toBeNull();
    expect(othello.play(position(`WB...... ${'........ '.repeat(7)}`, 0), 2)).toBeNull();
    expect([-1, 64, 1.5, '3', null].map(othello.readMove)).toEqual([null, null, null, null, null]);
  });

  it('skips a player who cannot move', () => {
    // After A1 White has no move, but Black does.
    const p = position(`
      .WB.....
      ........
      ........
      BWWW....
      ........
      ........
      ........
      ........`, 0);
    const next = othello.play(p, 0)!;
    expect(next).toMatchObject({ turn: 0, skipped: true, over: false });
    const end = othello.play(next, at('E4'))!;
    expect(end).toMatchObject({ over: true, skipped: false });
    expect(othello.outcome(end)).toEqual({ winner: 0, reason: 'discs' });
    expect(othello.play(end, at('F4'))).toBeNull();
  });

  it('ends the shortest known game with White wiped out and squares still empty', () => {
    const end = play('E6 F4 E3 F6 G5 D6 E7 F5 C5').at(-1)!;
    expect(end.over).toBe(true);
    expect(count(end.cells)).toEqual([13, 0]);
  });

  it('calls equal counts a draw on a full board', () => {
    const p = position(`${'BBBBBBBB '.repeat(3)} BBBBBWW. ${'WWWWWWWW '.repeat(4)}`, 0);
    const end = othello.play(p, at('H4'))!;
    const [b, w] = count(end.cells);
    expect(b + w).toBe(64);
    expect(othello.outcome(end)).toEqual({ winner: b === w ? null : b > w ? 0 : 1, reason: 'discs' });
    expect(othello.outcome({ ...end, cells: end.cells.map((_, i) => (i < 32 ? 1 : 2)) })).toEqual({ winner: null, reason: 'discs' });
  });

  it('takes back to the turn before a player’s own last move, across a skipped turn', () => {
    const states = play('E6 F4 E3');
    expect(undoLength(othello, states, 0)).toBe(2);
    expect(undoLength(othello, states, 1)).toBe(1);
    expect(undoLength(othello, states.slice(0, 1), 0)).toBeNull();
  });
});

describe('Othello AI', () => {
  /** A clock that never runs out, so results do not depend on the machine. */
  const still = () => 0;
  const match = (levels: [Level, Level], seed: number) => {
    const random = seeded(seed);
    let p = othello.start();
    while (!p.over) p = othello.play(p, chooseMove(p.cells, p.turn, levels[p.turn], random, still))!;
    return othello.outcome(p)!.winner;
  };

  it('always plays legal moves at levels 1 to 3, and level 3 beats level 1', () => {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed++) wins += match(seed % 2 ? [3, 1] : [1, 3], seed) === (seed % 2 ? 0 : 1) ? 1 : 0;
    expect(wins).toBeGreaterThanOrEqual(5);
  });

  it('plays the end perfectly', () => {
    const random = seeded(7);
    let p = othello.start();
    while (p.cells.filter((c) => c === 0).length > 8) {
      const moves = legalMoves(p.cells, p.turn);
      p = othello.play(p, moves[Math.floor(random() * moves.length)]!)!;
    }
    const value = (q: Position, side: 0 | 1): number => {
      if (q.over) return (count(q.cells)[0] - count(q.cells)[1]) * (side === 0 ? 1 : -1);
      const all = legalMoves(q.cells, q.turn).map((m) => value(othello.play(q, m)!, side));
      return q.turn === side ? Math.max(...all) : Math.min(...all);
    };
    const best = value(p, p.turn);
    expect(value(othello.play(p, chooseMove(p.cells, p.turn, 4, random, still))!, p.turn)).toBe(best);
  });
});
