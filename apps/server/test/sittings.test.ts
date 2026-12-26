import { expect, it } from 'vitest';
import { database } from '../src/accounts/database.ts';
import { recordSittings, skillOf, type Sitting } from '../src/accounts/sittings.ts';
import { memoryD1 } from './d1.ts';

const { d1, db } = memoryD1();
const sitting = (id: string, change: Partial<Sitting> = {}): Sitting => ({ id, user: 'A', game: 'poker', kind: 'casual', hands: 30, wins: 6, draws: 1, gain: 15, seconds: 600, ended: 1, ...change });

it('a sitting counts once, only for members, and skill needs enough hands', async () => {
  await database(d1);
  db.exec("INSERT INTO users (id, sub, name, avatar, created) VALUES ('A', 'a', 'Anna', 'blue', 0)");
  await recordSittings(d1, [sitting('one'), sitting('gone', { user: 'B' })]);
  await recordSittings(d1, [sitting('one')]);
  const totals = () => db.prepare('SELECT user, kind, hands, wins, draws, gain FROM card_stats ORDER BY kind').all().map((r) => ({ ...r }));
  expect(totals()).toEqual([{ user: 'A', kind: 'casual', hands: 30, wins: 6, draws: 1, gain: 15 }]);
  expect(await skillOf(d1, 'A', 'poker')).toBeNull();
  await recordSittings(d1, [sitting('two', { kind: 'mixed', gain: 25 })]);
  expect(totals()).toHaveLength(2);
  expect(await skillOf(d1, 'A', 'poker')).toBe(1345); // 40 big blinds in 60 hands, drawn towards the middle.
  expect(await skillOf(d1, 'A', 'dummy')).toBeNull();
});
