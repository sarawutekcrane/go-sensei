/** Tables for members. Each step runs once, in order, and is never edited after a release; changes are new steps. */
export const STEPS: readonly (readonly string[])[] = [[
  // `sub` is the sign-in provider's name for the person. No address is stored.
  'CREATE TABLE users (id TEXT PRIMARY KEY, sub TEXT NOT NULL UNIQUE, name TEXT NOT NULL, avatar TEXT NOT NULL, picture TEXT, open INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)',
  // One row per direction. state: asked, asking, friend, blocked.
  'CREATE TABLE friends (user TEXT NOT NULL, other TEXT NOT NULL, state TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user, other)) WITHOUT ROWID',
  'CREATE TABLE ratings (user TEXT NOT NULL, game TEXT NOT NULL, rating INTEGER NOT NULL, played INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY (user, game)) WITHOUT ROWID',
  'CREATE INDEX ratings_top ON ratings (game, rating DESC)',
  'CREATE TABLE activity (game TEXT NOT NULL, month TEXT NOT NULL, user TEXT NOT NULL, PRIMARY KEY (game, month, user)) WITHOUT ROWID',
  // kind: ranked, casual. Seconds played are summed.
  'CREATE TABLE stats (user TEXT NOT NULL, game TEXT NOT NULL, kind TEXT NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL, draws INTEGER NOT NULL, seconds INTEGER NOT NULL, PRIMARY KEY (user, game, kind)) WITHOUT ROWID',
  // Games against the AI are played on the device, so these are the device's own totals.
  'CREATE TABLE ai_stats (user TEXT NOT NULL, device TEXT NOT NULL, game TEXT NOT NULL, wins INTEGER NOT NULL, losses INTEGER NOT NULL, draws INTEGER NOT NULL, PRIMARY KEY (user, device, game)) WITHOUT ROWID',
  // Players are null for guests and deleted members. winner: 0, 1 or null for a draw.
  'CREATE TABLE matches (id TEXT PRIMARY KEY, game TEXT NOT NULL, kind TEXT NOT NULL, a TEXT, b TEXT, winner INTEGER, reason TEXT NOT NULL, change_a INTEGER, change_b INTEGER, seconds INTEGER NOT NULL, ended INTEGER NOT NULL, counted INTEGER NOT NULL) WITHOUT ROWID',
  'CREATE INDEX matches_a ON matches (a, ended DESC)',
  'CREATE INDEX matches_b ON matches (b, ended DESC)',
  'CREATE INDEX matches_ended ON matches (ended)',
  'CREATE TABLE reports (id TEXT PRIMARY KEY, by TEXT NOT NULL, about TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID',
  'CREATE INDEX reports_open ON reports (done, at)',
], [
  // Card games count hands. kind: casual (people only) or mixed (with computer players). gain: big blinds or points.
  'CREATE TABLE card_stats (user TEXT NOT NULL, game TEXT NOT NULL, kind TEXT NOT NULL, hands INTEGER NOT NULL, wins INTEGER NOT NULL, draws INTEGER NOT NULL, gain REAL NOT NULL, PRIMARY KEY (user, game, kind)) WITHOUT ROWID',
  // One stay at a table.
  'CREATE TABLE sittings (id TEXT PRIMARY KEY, user TEXT NOT NULL, game TEXT NOT NULL, kind TEXT NOT NULL, hands INTEGER NOT NULL, wins INTEGER NOT NULL, draws INTEGER NOT NULL, gain REAL NOT NULL, seconds INTEGER NOT NULL, ended INTEGER NOT NULL) WITHOUT ROWID',
  'CREATE INDEX sittings_user ON sittings (user, ended DESC)',
  'CREATE INDEX sittings_ended ON sittings (ended)',
  // Games for which the owner has stopped new online rooms.
  'CREATE TABLE paused (game TEXT PRIMARY KEY) WITHOUT ROWID',
]];
/** Every table, in an order in which they can be filled again. */
export const TABLES = STEPS.flat().flatMap((sql) => /^CREATE TABLE (\w+)/.exec(sql)?.[1] ?? []);

let ready: Promise<void> | null = null;

async function prepare(db: D1Database) {
  await db.prepare('CREATE TABLE IF NOT EXISTS versions (version INTEGER PRIMARY KEY)').run();
  const now = (await db.prepare('SELECT MAX(version) AS v FROM versions').first<{ v: number | null }>())?.v ?? 0;
  for (let v = now; v < STEPS.length; v++) {
    try {
      // A batch is one transaction. The version row makes a second copy of this Worker fail instead of repeating the step.
      await db.batch([db.prepare('INSERT INTO versions VALUES (?)').bind(v + 1), ...STEPS[v]!.map((sql) => db.prepare(sql))]);
    } catch (e) {
      const done = (await db.prepare('SELECT MAX(version) AS v FROM versions').first<{ v: number | null }>())?.v ?? 0;
      if (done <= v) throw e;
    }
  }
}

/** The database with its tables up to date. Checked once per running copy of the Worker. */
export async function database(db: D1Database): Promise<D1Database> {
  ready ??= prepare(db).catch((e: unknown) => {
    ready = null;
    throw e;
  });
  await ready;
  return db;
}
