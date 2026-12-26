import { describe, expect, it } from 'vitest';
import { newGame, parsePoint, pass, play, replay, resume, whyIllegal, type GameState } from '@go-sensei/rules';
import { LightSearch, deadFromOwnership, planFor, positionQuery, selectMove, type KataGoReply } from '../src/index.ts';

const cfg = { size: 9, rules: 'japanese', komi: 6.5, handicap: 0 } as const;
const seeded = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const at = (g: GameState, ...labels: string[]) => labels.reduce((s, l) => { const p = parsePoint(l, 9)!; return play(s, p.x, p.y); }, g);

describe('positionQuery', () => {
  it('sends moves, passes and a Chinese handicap bonus as komi', () => {
    const g = pass(at(newGame({ ...cfg, rules: 'chinese', handicap: 2, komi: 0.5 }), 'E5'));
    const q = positionQuery(g.config, g.actions);
    expect(q).toMatchObject({ komi: 2.5, initialPlayer: 'W', moves: [['W', 4, 4], ['B', -1, -1]] });
    expect(q.initialStones).toHaveLength(2);
  });

  it('converts prisoners to komi when play resumes after scoring', () => {
    const g = resume(pass(pass(at(newGame(cfg), 'B9', 'A9', 'A8')))); // Black captured one stone.
    const q = positionQuery(g.config, g.actions);
    expect(q).toMatchObject({ komi: 5.5, moves: [], initialPlayer: 'W' });
    expect(q.initialStones).toHaveLength(2);
  });
});

describe('selectMove', () => {
  const g = at(newGame(cfg), 'E5'); // White to play; scores are from Black's side.
  const reply: KataGoReply = { moveInfos: [
    { move: 'E5', visits: 9, order: 0, scoreLead: -9 }, // Occupied: must be dropped.
    { move: 'C3', visits: 5, order: 1, scoreLead: 1 },
    { move: 'A1', visits: 1, order: 2, scoreLead: 30 },
  ] };

  it('plays the best legal move at full strength', () => {
    expect(selectMove(g, reply, planFor(5, 'balanced'))).toEqual(parsePoint('C3', 9));
  });

  it('weak levels vary but avoid huge losses most of the time, and stay legal', () => {
    const random = seeded();
    let blunders = 0;
    for (let k = 0; k < 200; k++) {
      const m = selectMove(g, reply, planFor(1, 'lite'), random);
      if (m === 'pass') throw new Error('unexpected pass');
      expect(whyIllegal(g, m.x, m.y)).toBeNull();
      if (m.x === 0 && m.y === 8) blunders++;
    }
    expect(blunders).toBeLessThan(20);
  });

  it('passes when the engine prefers to, and refuses an empty reply', () => {
    expect(selectMove(g, { moveInfos: [{ move: 'pass', visits: 5, order: 0, scoreLead: 0 }] }, planFor(1, 'lite'))).toBe('pass');
    expect(() => selectMove(g, { moveInfos: [] }, planFor(1, 'lite'))).toThrow();
  });
});

it('levels never depend on a different model, and the profile only caps strong levels', () => {
  expect(planFor(5, 'strong').visits).toBeGreaterThan(planFor(5, 'lite').visits);
  expect(planFor(1, 'strong')).toEqual(planFor(1, 'lite'));
});

it('proposes a chain as dead only when the opponent owns its points', () => {
  const g = at(newGame(cfg), 'A9', 'J1');
  const own = new Array<number>(81).fill(-1);
  expect(deadFromOwnership(g, own)).toEqual([0]);
});

describe('light engine', () => {
  it('captures a large group in atari', () => {
    // White E5 D5 C5 has one liberty left at F5.
    const g = at(newGame({ ...cfg, rules: 'chinese' }), 'E6', 'E5', 'D6', 'D5', 'C6', 'C5', 'E4', 'J1', 'D4', 'J2', 'C4', 'J3', 'B5', 'J4');
    const s = new LightSearch(g, seeded());
    s.run(1500);
    expect(s.best()).toEqual(parsePoint('F5', 9));
  });

  it.each(['chinese', 'japanese'] as const)('finishes a legal %s game against itself', (rules) => {
    const random = seeded(5);
    let g = newGame({ ...cfg, rules });
    while (g.phase === 'play' && g.actions.length < 200) {
      const s = new LightSearch(g, random);
      s.run(60);
      const m = s.best();
      g = m === 'pass' ? pass(g) : play(g, m.x, m.y);
    }
    expect(g.phase).toBe('scoring');
    expect(replay(g.config, g.actions).board).toEqual(g.board);
  });
});
