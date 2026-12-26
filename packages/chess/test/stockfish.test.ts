import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('ships Stockfish exactly as recorded in THIRD_PARTY_NOTICES.md', () => {
  const notices = readFileSync(new URL('../../../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8');
  for (const file of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) {
    const data = readFileSync(new URL(`../../../apps/web/public/stockfish/${file}`, import.meta.url));
    expect(notices).toContain(`| \`${file}\` | \`${createHash('sha256').update(data).digest('hex')}\` |`);
  }
});
