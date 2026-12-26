import { DatabaseSync } from 'node:sqlite';

/** Just enough of D1 on top of SQLite in memory: the same SQL, and a batch as one transaction. */
export function memoryD1() {
  const db = new DatabaseSync(':memory:');
  const statement = (sql: string, values: unknown[] = []) => {
    const all = () => ({ results: db.prepare(sql).all(...(values as string[])).map((r) => ({ ...r })) });
    return { bind: (...v: unknown[]) => statement(sql, v), all: async () => all(), run: async () => all(), first: async () => all().results[0] ?? null, now: all };
  };
  return {
    db,
    d1: {
      prepare: (sql: string) => statement(sql),
      async batch(steps: { now: () => unknown }[]) {
        db.exec('BEGIN');
        try {
          const out = steps.map((s) => s.now());
          db.exec('COMMIT');
          return out;
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      },
    } as unknown as D1Database,
  };
}
