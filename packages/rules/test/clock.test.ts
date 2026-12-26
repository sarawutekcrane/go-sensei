import { describe, expect, it } from 'vitest';
import { isTimed, newClock, newGame, pass, play, readClock, spendTime, toSgf, fromSgf, turnLimit } from '../src/index.ts';

const control = { main: 60, periods: 3, period: 30 };
const full = newClock(control).B;

describe('clock', () => {
  it('uses the main time first, then byo-yomi periods', () => {
    expect(readClock(control, full, 0)).toEqual({ main: true, ms: 60_000, periods: 3 });
    expect(readClock(control, full, 59_999)).toEqual({ main: true, ms: 1, periods: 3 });
    expect(readClock(control, full, 60_000)).toEqual({ main: false, ms: 30_000, periods: 3 });
    expect(readClock(control, full, 95_000)).toEqual({ main: false, ms: 25_000, periods: 2 });
    expect(readClock(control, full, turnLimit(control, full) - 1)).toEqual({ main: false, ms: 1, periods: 1 });
    expect(readClock(control, full, turnLimit(control, full))).toBeNull();
  });

  it('gives back a period that was not used up', () => {
    const last = { main: 0, periods: 1 };
    expect(spendTime(control, full, 20_000)).toEqual({ main: 40_000, periods: 3 });
    expect(spendTime(control, full, 80_000)).toEqual({ main: 0, periods: 3 });
    expect(spendTime(control, last, 29_999)).toEqual(last);
    expect(spendTime(control, last, 30_000)).toBeNull();
  });

  it('loses at once without byo-yomi', () => {
    const sudden = { main: 60, periods: 0, period: 0 };
    expect(readClock(sudden, newClock(sudden).W, 60_000)).toBeNull();
  });

  it('times play only, after each first turn', () => {
    const one = play(newGame({ size: 9, rules: 'chinese', komi: 7.5, handicap: 0 }), 4, 4);
    expect(isTimed(one)).toBe(false);
    expect(isTimed(play(one, 2, 2))).toBe(true);
    expect(isTimed(pass(pass(one)))).toBe(false);
  });

  it('writes the time limit to SGF', () => {
    const sgf = toSgf({ size: 9, rules: 'chinese', komi: 7.5, handicap: 0, time: control }, []);
    expect(sgf).toContain('TM[60]OT[3x30 byo-yomi]');
    expect(fromSgf(sgf).config.size).toBe(9);
  });
});
