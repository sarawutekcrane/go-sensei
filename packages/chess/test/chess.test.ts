import { describe, expect, it } from 'vitest';
import { CLAIM, canMate, chess, claim, fromUci, legalMoves, toUci, type Position } from '../src/index.ts';
import { apply, fromFen, legal, type Placement } from '../src/pieces.ts';

const count = (p: Placement, depth: number): number => (depth === 0 ? 1 : legal(p).reduce((n, m) => n + (depth === 1 ? 1 : count(apply(p, m), depth - 1)), 0));
const place = (fen: string): Position => ({ ...chess.start(), ...fromFen(fen) });
const play = (p: Position, text: string) => text.split(' ').reduce((s, m) => chess.play(s, fromUci(m))!, p);
const end = (fen: string, moves: string) => play(place(fen), moves).over;

describe('chess', () => {
  // Published counts: https://www.chessprogramming.org/Perft_Results
  it.each([
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039]],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812]],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486]],
  ])('finds the published number of moves from %s', (fen, counts) => {
    expect(counts.map((_, i) => count(fromFen(fen), i + 1))).toEqual(counts);
  });

  it('ends by mate and stalemate', () => {
    expect(play(chess.start(), 'f2f3 e7e5 g2g4 d8h4').over).toEqual({ winner: 1, reason: 'mate' });
    expect(end('7k/8/5KQ1/8/8/8/8/8 w - - 0 1', 'g6f7')).toEqual({ winner: null, reason: 'stalemate' });
  });

  it('asks for the kind a pawn becomes', () => {
    const p = place('7k/P7/8/8/8/8/8/K7 w - - 0 1');
    expect(chess.play(p, [8, 0])).toBeNull();
    expect(legalMoves(p).filter((m) => m[0] === 8).map(toUci)).toEqual(['a7a8q', 'a7a8r', 'a7a8b', 'a7a8n']);
    expect(['q', 'r', 'b', 'n'].map((k) => play(p, `a7a8${k}`).cells[0])).toEqual([2, 5, 3, 4]);
    expect(fromUci('a7a8n')).toEqual([8, 0, 4]);
  });

  it('takes in passing only at once', () => {
    const p = play(chess.start(), 'e2e4 a7a6 e4e5 d7d5');
    expect(play(p, 'e5d6').taken).toEqual([14]);
    expect(chess.play(play(p, 'h2h3 h7h6'), fromUci('e5d6'))).toBeNull();
  });

  it('lets a draw be claimed at the third repetition and ends it at the fifth', () => {
    const round = 'g1f3 g8f6 f3g1 f6g8';
    const twice = play(chess.start(), round);
    expect([claim(twice), chess.play(twice, CLAIM)]).toEqual([null, null]);
    const third = play(twice, round);
    expect(chess.play(third, CLAIM)!.over).toEqual({ winner: null, reason: 'claim-repetition' });
    const four = play(third, round);
    expect(four.over).toBeNull();
    expect(play(four, round).over).toEqual({ winner: null, reason: 'fivefold' });
    // Losing the right to castle makes a different position.
    const moved = play(place('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'e1e2 e8e7 e2e1 e7e8 e1e2 e8e7 e2e1 e7e8');
    expect(claim(moved)).toBeNull();
  });

  it('counts fifty moves for a claim and seventy-five for a draw', () => {
    const p = place('7k/8/8/8/8/8/8/KQ6 w - - 0 1');
    expect(claim({ ...p, quiet: 99 })).toBeNull();
    expect(chess.play({ ...p, quiet: 100 }, CLAIM)!.over).toEqual({ winner: null, reason: 'claim-fifty' });
    expect(play({ ...p, quiet: 149 }, 'b1b2').over).toEqual({ winner: null, reason: 'seventy-five' });
    expect(play({ ...place('7k/8/6K1/8/8/8/8/Q7 w - - 0 1'), quiet: 149 }, 'a1a8').over).toEqual({ winner: 0, reason: 'mate' }); // Mate comes first.
  });

  it('knows positions in which nobody can win', () => {
    expect(end('7k/8/8/8/8/8/1n6/K6N w - - 0 1', 'a1b2')).toEqual({ winner: null, reason: 'dead' });
    const can = (fen: string) => canMate(fromFen(fen).cells, 0);
    expect(can('k7/8/8/8/8/8/8/KQ6 w - - 0 1')).toBe(true);
    expect(can('kr6/8/8/8/8/8/8/K7 w - - 0 1')).toBe(false);
    expect(can('kq6/8/8/8/8/8/8/KN6 w - - 0 1')).toBe(false);
    expect(can('kp6/8/8/8/8/8/8/KN6 w - - 0 1')).toBe(true);
    expect(can('kr6/8/8/8/8/8/8/KB6 w - - 0 1')).toBe(false);
  });

  it('refuses nonsense from the network', () => {
    for (const v of [null, 5, [], [1], [1, 64], [1, 1.5], ['a', 'b'], [1, 2, 6], [1, 2, 3, 4]]) expect(chess.readMove(v)).toBeNull();
    expect(chess.readMove([8, 0, 2])).toEqual([8, 0, 2]);
  });
});
