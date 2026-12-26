import { describe, expect, it } from 'vitest';
import { chainAt, parsePoint, play, score } from '@go-sensei/rules';
import { LESSONS, PUZZLES, type Step } from '../src/index.ts';
import { achieves, index, solve, start } from './verify.ts';

const all: [string, Step][] = [
  ...LESSONS.flatMap((l) => l.steps.map((s, i): [string, Step] => [`${l.id} ${i + 1}`, s])),
  ...PUZZLES.map((p): [string, Step] => [p.id, p]),
];
const tasks = all.filter(([, s]) => s.task);

it('ids are unique and every text has both languages', () => {
  const ids = [...LESSONS.map((l) => l.id), ...PUZZLES.map((p) => `p/${p.id}`)];
  expect(new Set(ids).size).toBe(ids.length);
  const texts = all.flatMap(([, s]) => [s.text, ...(s.task ? [s.task.hint, s.task.done] : [])]);
  for (const [th, en] of texts) {
    expect(th).toMatch(/[\u0E00-\u0E7F]/);
    expect(en).not.toMatch(/[\u0E00-\u0E7F]/);
  }
});

it.each(all)('%s: is a possible position with marks on the board', (_, step) => {
  expect(() => start(step)).not.toThrow();
  for (const m of step.marks ?? []) expect(parsePoint(m, 9)).not.toBeNull();
});

describe('answers', () => {
  it.each(tasks)('%s: accepts exactly the moves that reach its goal', (_, step) => {
    const { goal, answers } = step.task!;
    const g = start(step);
    if (goal.kind === 'point') for (const a of answers) expect(achieves(g, index(a), goal)).toBe(true);
    else expect(solve(g, goal)).toEqual([...answers].sort());
  });

  it.each(tasks.filter(([, s]) => s.task!.line))('%s: its follow-up is legal and ends in a capture', (_, step) => {
    const { answers, line } = step.task!;
    const g = [answers[0]!, ...line!].reduce((s, l) => { const p = parsePoint(l, 9)!; return play(s, p.x, p.y); }, start(step));
    expect(g.captures.B).toBeGreaterThan(0);
  });
});

describe('statements made in the text', () => {
  const step = (id: string, n: number) => LESSONS.find((l) => l.id === id)!.steps[n - 1]!;

  it('marks every liberty it counts', () => {
    for (const [id, n, at] of [['liberties', 1, 'E5'], ['liberties', 2, 'E5'], ['groups', 1, 'E5']] as const) {
      const libs = [...chainAt(start(step(id, n)).board, index(at), 9).liberties].sort((a, b) => a - b);
      expect(step(id, n).marks!.map(index).sort((a, b) => a - b)).toEqual(libs);
    }
  });

  it('gives the right totals in the scoring lesson', () => {
    const g = start(step('scoring', 2));
    expect([score(g).black.total, score(g).white.total]).toEqual([36, 45]);
    const jp = score({ ...g, config: { ...g.config, rules: 'japanese' } });
    expect([jp.black.total, jp.white.total]).toEqual([27, 36]);
  });

  it('cannot capture the group shown with two eyes', () => {
    expect(solve({ ...start(step('eyes', 1)), toPlay: 'W' }, { kind: 'kill', target: 'B9' })).toEqual([]);
  });
});
