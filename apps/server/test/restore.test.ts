import { expect, it } from 'vitest';
import { TABLES, database } from '../src/accounts/database.ts';
import { restoreSql, type Backup } from '../src/accounts/restore.ts';
import { recordMatch } from '../src/accounts/results.ts';
import { recordSittings } from '../src/accounts/sittings.ts';
import { memoryD1 } from './d1.ts';

const all = (db: ReturnType<typeof memoryD1>['db']): Backup['tables'] => Object.fromEntries(TABLES.map((t) => [t, db.prepare(`SELECT * FROM ${t}`).all().map((r) => ({ ...r })) as Backup['tables'][string]]));

it('a backup brings back every table, on a used and on an empty database', async () => {
  const { d1, db } = memoryD1();
  await database(d1);
  db.exec("INSERT INTO users (id, sub, name, avatar, created) VALUES ('A', 'a', 'O''Hara; DROP TABLE users;', 'blue', 1), ('B', 'b', 'สมชาย', 'go', 2)");
  await recordMatch(d1, { id: 'm-1', game: 'go', kind: 'ranked', players: ['A', 'B'], result: { winner: 0, reason: 'score' }, seconds: 60, ended: Date.now() });
  await recordSittings(d1, [{ id: 's-1', user: 'B', game: 'poker', kind: 'mixed', hands: 3, wins: 1, draws: 0, gain: -2.5, seconds: 90, ended: Date.now() }]);
  const before = all(db);
  expect(before.ratings).toHaveLength(2);
  const sql = restoreSql(JSON.parse(JSON.stringify({ made: '', tables: before })));

  db.exec("DELETE FROM users; UPDATE ratings SET rating = 1; INSERT INTO paused VALUES ('go')");
  db.exec(sql);
  expect(all(db)).toEqual(before);

  const fresh = memoryD1();
  fresh.db.exec(sql);
  expect(all(fresh.db)).toEqual(before);
  expect(fresh.db.prepare('SELECT MAX(version) AS v FROM versions').get()).toEqual({ v: 2 });
});
