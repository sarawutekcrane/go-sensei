/**
 * Turns a backup made on the administration page into SQL that puts it back:
 *   node scripts/restore-members.ts backup.json > restore.sql
 * How to apply it: docs/ACCOUNTS.md. Nothing is sent anywhere by this script.
 */
import { readFileSync } from 'node:fs';
import { restoreSql } from '../apps/server/src/accounts/restore.ts';

process.stdout.write(restoreSql(JSON.parse(readFileSync(process.argv[2]!, 'utf8'))));
