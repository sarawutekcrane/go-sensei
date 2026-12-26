import { describe, expect, it } from 'vitest';
import { newGame, play, score } from '../src/index.ts';
import { diagram } from './helpers.ts';

// Black wall on column 4 (index 3), White wall on column 6 (index 5), one dame column between.
const SPLIT = Array.from({ length: 9 }, () => '...X.O...');

describe('area (Chinese) scoring', () => {
  it('counts stones plus territory and leaves dame neutral', () => {
    const s = score(diagram(SPLIT));
    expect(s.black).toMatchObject({ stones: 9, territory: 27, total: 36 });
    expect(s.white).toMatchObject({ stones: 9, territory: 27, total: 43.5 });
    expect([s.winner, s.margin, s.neutral.length]).toEqual(['W', 7.5, 9]);
  });

  it('ignores prisoners, removes dead stones and credits handicap', () => {
    const rows = [...SPLIT];
    rows[4] = '.O.X.O...';
    const g = { ...diagram(rows, { komi: 0.5 }), captures: { B: 5, W: 0 } };
    expect(score(g).black.territory).toBe(0);
    const s = score(g, { dead: [37], seki: [] });
    expect(s.black.total).toBe(36);
    const h = score({ ...g, config: { ...g.config, handicap: 3 } }, { dead: [37], seki: [] });
    expect(h.white).toMatchObject({ handicapBonus: 3, total: 39.5 });
  });
});

describe('territory (Japanese) scoring', () => {
  it('counts territory plus captures and agreed dead stones', () => {
    const rows = [...SPLIT];
    rows[4] = '.O.X.O...';
    const g = { ...diagram(rows, { rules: 'japanese', komi: 6.5 }), captures: { B: 2, W: 1 } };
    const s = score(g, { dead: [37], seki: [] });
    expect(s.black).toMatchObject({ territory: 27, prisoners: 3, total: 30 });
    expect(s.white).toMatchObject({ territory: 27, prisoners: 1, handicapBonus: 0, total: 34.5 });
    expect([s.winner, s.margin]).toEqual(['W', 4.5]);
  });

  it('gives a different result from area scoring on the same position', () => {
    // Black spent two extra moves inside its own area: free under area rules, costly under territory rules.
    const rows = [...SPLIT];
    rows[0] = 'XX.X.O...';
    const area = score(diagram(rows, { komi: 0 }));
    const terr = score(diagram(rows, { komi: 0, rules: 'japanese' }));
    expect([area.winner, area.margin]).toEqual([null, 0]);
    expect([terr.winner, terr.margin]).toEqual(['W', 2]);
  });

  it('does not count eyes of chains marked seki, while area scoring does', () => {
    // Each side has one corner eye and they share liberties.
    const rows = ['.XO.OX...', 'XXOOOX...', 'OOXXXX...', '..OOOOOO.'];
    const g = diagram(rows, { rules: 'japanese', komi: 0 });
    const eye = 0;
    expect(score(g).owner[eye]).toBe('B');
    expect(score(g, { dead: [], seki: [1] }).owner[eye]).toBeNull();
    const c = diagram(rows, { komi: 0 });
    expect(score(c, { dead: [], seki: [1] }).owner[eye]).toBe('B');
  });
});

it('credits an empty board to nobody and a lone colour with everything', () => {
  const g = newGame({ size: 9, rules: 'chinese', komi: 0, handicap: 0 });
  expect(score(g)).toMatchObject({ winner: null, margin: 0 });
  expect(score(play(g, 4, 4)).black.total).toBe(81);
});
