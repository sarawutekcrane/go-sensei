import type { Page } from '@playwright/test';

/** A short game with double and triple captures that Black wins by taking everything. */
export const GAME = [[51, 44], [12, 19], [58, 51], [19, 26], [44, 35], [26, 44, 58], [53, 44], [58, 40], [55, 46], [40, 26], [60, 51], [26, 53, 39], [62, 53], [39, 60, 42], [56, 49], [42, 56]] as const;
export const at = (page: Page, square: number) => page.locator(`.square[data-at="${square}"]`);
export async function play(page: Page, path: readonly number[]) {
  for (const square of path) await at(page, square).click();
}
/** Moves such as "e2e4" as squares counted from a8. */
export const line = (text: string) => text.split(' ').map((m) => [0, 2].map((i) => 'abcdefgh'.indexOf(m[i]!) + (8 - Number(m[i + 1])) * 8));
