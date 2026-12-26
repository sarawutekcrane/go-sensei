import { describe, expect, it } from 'vitest';
import { applyAction, chainAt, handicapPoints, legalMoves, maxHandicap, newGame, parsePoint, pass, play, pointLabel, replay, resume, toSgf, undo, whyIllegal, type BoardSize, type RuleSet } from '../src/index.ts';
import { diagram } from './helpers.ts';

const cfg = (size: BoardSize = 9, rules: RuleSet = 'chinese') => ({ size, rules, komi: 7.5, handicap: 0 });
const RULES: RuleSet[] = ['chinese', 'japanese'];

describe.each(RULES)('%s: placement and capture', (rules) => {
  it.each([9, 13, 19] as BoardSize[])('starts %i empty with every point legal and Black to move', (size) => {
    const g = newGame(cfg(size, rules));
    expect(g.toPlay).toBe('B');
    expect(legalMoves(g)).toHaveLength(size * size);
  });

  it('captures a multi-stone chain and counts prisoners', () => {
    const g = play(diagram(['.XX', 'XOO', '.XX'], { rules }), 3, 1);
    expect(g.board[10]).toBe(0);
    expect(g.board[11]).toBe(0);
    expect(g.captures).toEqual({ B: 2, W: 0 });
  });

  it('captures two separate chains with one move', () => {
    const g = play(diagram(['O.O', 'X.X'], { rules }), 1, 0);
    // The left stone has no liberty left; the right one still has one.
    expect([g.board[0], g.board[2], g.captures.B]).toEqual([0, 2, 1]);
    const both = play(diagram(['XO.OX', '.X.X.'], { rules }), 2, 0);
    expect(both.captures.B).toBe(2);
  });

  it('rejects suicide, single and multi-stone, but allows a capture that makes a liberty', () => {
    expect(whyIllegal(diagram(['.O', 'O.'], { rules }), 0, 0)).toBe('suicide');
    expect(whyIllegal(diagram(['X.O', 'OO.'], { rules }), 1, 0)).toBe('suicide');
    expect(whyIllegal(diagram(['.OX', 'OX.', 'X..'], { rules }), 0, 0)).toBeNull();
  });

  it('rejects occupied, off-board and out-of-turn moves', () => {
    const g = play(newGame(cfg(9, rules)), 4, 4);
    expect(whyIllegal(g, 4, 4)).toBe('occupied');
    expect(whyIllegal(g, 9, 0)).toBe('off-board');
    expect(() => applyAction(g, { type: 'play', color: 'B', x: 0, y: 0 })).toThrow('wrong-turn');
  });

  it('bans immediate ko recapture and allows it after an exchange elsewhere', () => {
    const ko = ['.XO.', 'XO.O', '.XO.'];
    let g = play(diagram(ko, { rules }), 2, 1);
    expect(g.captures.B).toBe(1);
    expect(whyIllegal(g, 1, 1)).toBe('ko');
    g = play(play(g, 8, 8), 8, 0);
    expect(whyIllegal(g, 1, 1)).toBeNull();
  });
});

describe('repetition', () => {
  /** Three kos where every move is a ko capture, cycling the whole board in six moves. */
  function cycle(rules: RuleSet) {
    return diagram([
      '.XO...XO.',
      'XO.O.X.XO',
      '.XO...XO.',
      '.........',
      '.XO......',
      'XO.O.....',
      '.XO......',
    ], { rules });
  }

  it('superko forbids recreating any earlier position under Chinese rules', () => {
    let g = cycle('chinese');
    // B takes ko 1, W takes ko 2, B takes ko 3, W retakes ko 1, B retakes ko 2, W would retake ko 3.
    g = play(g, 2, 1);
    g = play(g, 6, 1);
    g = play(g, 2, 5);
    g = play(g, 1, 1);
    g = play(g, 7, 1);
    expect(whyIllegal(g, 1, 5)).toBe('superko');
  });

  it('Japanese rules allow the cycle and flag it for a no-result agreement', () => {
    let g = cycle('japanese');
    for (const [x, y] of [[2, 1], [6, 1], [2, 5], [1, 1], [7, 1]] as const) {
      g = play(g, x, y);
      expect(g.repetition).toBe(false);
    }
    g = play(g, 1, 5);
    expect(g.repetition).toBe(true);
    expect(g.phase).toBe('play');
  });
});

describe('flow', () => {
  it('two passes open scoring; resuming keeps the turn order', () => {
    let g = pass(pass(play(newGame(cfg()), 4, 4)));
    expect(g.phase).toBe('scoring');
    expect(whyIllegal(g, 0, 0)).toBe('not-playing');
    g = resume(g);
    expect([g.phase, g.toPlay, g.passes]).toEqual(['play', 'W', 0]);
    expect(pass(g).phase).toBe('play');
  });

  it('a stone between passes resets the count', () => {
    expect(pass(play(pass(newGame(cfg())), 0, 0)).phase).toBe('play');
  });

  it('undo and replay reproduce captures and ko state', () => {
    let g = newGame(cfg());
    for (const [x, y] of [[1, 0], [0, 0], [0, 1]] as const) g = play(g, x, y);
    expect(g.captures.B).toBe(1);
    const back = undo(g);
    expect([back.captures.B, back.board[0]]).toEqual([0, 2]);
    expect(replay(g.config, g.actions).board).toEqual(g.board);
    expect(() => replay(cfg(), [{ type: 'play', color: 'B', x: 0, y: 0 }, { type: 'play', color: 'W', x: 0, y: 0 }])).toThrow('occupied');
  });

  it('places handicap stones and gives White the first move', () => {
    for (const size of [9, 13, 19] as BoardSize[]) {
      for (let n = 2; n <= maxHandicap(size); n++) {
        expect(new Set(handicapPoints(size, n).map((p) => pointLabel(p, size))).size).toBe(n);
      }
    }
    const g = newGame({ ...cfg(19), handicap: 4 });
    expect(g.toPlay).toBe('W');
    expect(g.board.filter((c) => c === 1)).toHaveLength(4);
    expect(() => newGame({ ...cfg(), handicap: 1 })).toThrow();
    expect(() => newGame({ ...cfg(), komi: 6.3 })).toThrow();
  });

  it('random games never leave a chain without liberties', () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (const rules of RULES) {
      let g = newGame(cfg(9, rules));
      for (let k = 0; k < 250 && g.phase === 'play'; k++) {
        const legal = legalMoves(g);
        const i = legal[rnd(legal.length)];
        g = i === undefined ? pass(g) : play(g, i % 9, Math.floor(i / 9));
        g.board.forEach((c, j) => c && expect(chainAt(g.board, j, 9).liberties.size).toBeGreaterThan(0));
      }
    }
  });
});

describe('coordinates and SGF', () => {
  it('skips I in labels but not in SGF', () => {
    expect(pointLabel({ x: 8, y: 0 }, 19)).toBe('J19');
    expect(parsePoint('J19', 19)).toEqual({ x: 8, y: 0 });
    expect(parsePoint('I5', 19)).toBeNull();
    expect(parsePoint('K1', 9)).toBeNull();
    const g = pass(play(newGame(cfg(19)), 8, 0));
    expect(toSgf(g.config, g.actions, { black: 'a]b' })).toBe('(;GM[1]FF[4]CA[UTF-8]AP[GoSensei]SZ[19]RU[Chinese]KM[7.5]PB[a\\]b];B[ia];W[])');
  });
});
