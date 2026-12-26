import { STEPS, TABLES } from './database.ts';

export interface Backup { made: string; tables: Record<string, Record<string, string | number | null>[]> }

const literal = (v: string | number | null) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`);
const NAME = /^\w+$/;

/** SQL that makes the members' database exactly what it was in the backup. It also works on an empty database. */
export function restoreSql({ tables }: Backup): string {
  const lines = ['CREATE TABLE IF NOT EXISTS versions (version INTEGER PRIMARY KEY);'];
  for (const table of [...TABLES].reverse()) lines.push(`DROP TABLE IF EXISTS ${table};`);
  lines.push('DELETE FROM versions;');
  for (const [i, step] of STEPS.entries()) lines.push(...step.map((sql) => `${sql};`), `INSERT INTO versions VALUES (${i + 1});`);
  for (const table of TABLES) {
    for (const row of tables[table] ?? []) {
      const columns = Object.keys(row);
      if (!columns.every((c) => NAME.test(c))) throw new Error(`A column of ${table} has an unexpected name`);
      lines.push(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((c) => literal(row[c]!)).join(', ')});`);
    }
  }
  return `${lines.join('\n')}\n`;
}
