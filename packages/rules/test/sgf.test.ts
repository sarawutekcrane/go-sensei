import { describe, expect, it } from 'vitest';
import { SgfError, fromSgf, newGame, pass, play, resume, toSgf, type GameState } from '../src/index.ts';

const problem = (text: string) => {
  try {
    fromSgf(text);
  } catch (e) {
    if (e instanceof SgfError) return [e.problem, e.move];
    throw e;
  }
  return null;
};

describe('fromSgf', () => {
  it.each([[9, 'chinese', 7.5, 0], [13, 'japanese', 6.5, 0], [19, 'japanese', 0.5, 6], [19, 'chinese', 0.5, 9]] as const)('round-trips a %i %s game (komi %f, handicap %i)', (size, rules, komi, handicap) => {
    let g: GameState = newGame({ size, rules, komi, handicap });
    g = play(play(g, 0, 1), 1, 1);
    g = resume(pass(pass(g)));
    g = play(g, size - 1, size - 1);
    const back = fromSgf(toSgf(g.config, g.actions, { black: 'a]b\\', result: 'B+R' }));
    expect(back).toEqual({ config: g.config, actions: g.actions, rulesAssumed: false, variationsSkipped: false });
  });

  it('follows only the first branch and reports the others', () => {
    const r = fromSgf('(;GM[1]SZ[9];B[aa](;W[bb](;B[cc])(;B[dd]))(;W[ee]))');
    expect(r.actions.map((a) => a.type === 'play' && a.x)).toEqual([0, 1, 2]);
    expect(r).toMatchObject({ variationsSkipped: true, rulesAssumed: true });
  });

  it('ignores comments, unknown properties and old-style names', () => {
    const r = fromSgf('\uFEFF junk (;GaMe[1]SiZe[9] RU[jp] C[text \\] ; ( more]\n;B[tt] XX[1][2];W[])');
    expect(r.actions).toEqual([{ type: 'pass', color: 'B' }, { type: 'pass', color: 'W' }]);
  });

  it('refuses what it cannot represent', () => {
    expect(problem('hello')).toEqual(['not-sgf', null]);
    expect(problem('(;GM[1]SZ[9];B[aa')).toEqual(['not-sgf', null]);
    expect(problem('(;GM[1]SZ[9];B[zz])')).toEqual(['not-sgf', null]);
    expect(problem('(;GM[2]SZ[9])')).toEqual(['not-go', null]);
    expect(problem('(;SZ[11])')).toEqual(['size', null]);
    expect(problem('(;SZ[9]KM[375])')).toEqual(['komi', null]);
    expect(problem('(;SZ[9]KM[abc])')).toEqual(['komi', null]);
    expect(problem('(;SZ[9]RU[AGA])')).toEqual(['rules', null]);
    expect(problem('(;SZ[9]AB[aa][bb])')).toEqual(['setup', null]);
    expect(problem('(;SZ[19]HA[12])')).toEqual(['setup', null]);
    expect(problem('(;SZ[9];B[aa];AW[bb])')).toEqual(['setup', null]);
    expect(problem('(;SZ[9];B[aa];B[bb])')).toEqual(['turn-order', 2]);
    expect(problem('(;SZ[9];B[aa];W[aa])')).toEqual(['illegal-move', 2]);
    expect(problem(`(;C[${'x'.repeat(1_000_001)}])`)).toEqual(['too-large', null]);
  });
});
