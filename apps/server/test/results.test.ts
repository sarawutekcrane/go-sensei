import { expect, it } from 'vitest';
import { eloChange, monthOf } from '../src/accounts/results.ts';

it('Elo moves by the surprise of the result', () => {
  expect([eloChange(1200, 1200, 1), eloChange(1200, 1200, 0.5), eloChange(1200, 1200, 0)]).toEqual([16, 0, -16]);
  expect([eloChange(1600, 1200, 1), eloChange(1600, 1200, 0), eloChange(1200, 1600, 0.5)]).toEqual([3, -29, 13]);
});

it('a month starts at midnight in Thailand', () => {
  expect(monthOf(Date.UTC(2026, 11, 31, 16, 59))).toBe('2026-12');
  expect(monthOf(Date.UTC(2026, 11, 31, 17, 0))).toBe('2027-01');
});
