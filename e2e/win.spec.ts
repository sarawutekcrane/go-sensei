import { expect, test, type Page } from '@playwright/test';
import { step } from './dummy-moves.ts';
import { cheers } from './helpers.ts';

const WON = { words: ['ชนะแล้ว!'], sounds: 1 };
const NOTHING = { words: [], sounds: 0 };
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const resign = async (page: Page) => {
  await button(page, 'เมนู').click();
  await button(page, 'ยอมแพ้').click();
  await page.getByRole('dialog').getByRole('button', { name: 'ยอมแพ้' }).click();
  await expect(page.getByTestId('result')).toBeVisible();
};
/** Opens a card table with these choices. */
const table = async (page: Page, game: string, options: object) => {
  await page.goto('');
  await page.evaluate(([key, o]) => localStorage.setItem(key!, o!), [`einsun-${game}-options`, JSON.stringify({ speed: 'fast', places: 2, ...options })]);
  await page.goto(`#/${game}/ai`);
  await button(page, 'เริ่มเล่น').click();
};
/** Whether the account of the finished hand says that this player gained. */
const gained = async (page: Page) => (await page.getByTestId('hand-result').getByRole('listitem').filter({ hasText: 'ผู้ทดสอบ' }).locator('b').textContent())!.startsWith('+');

for (const [game, words] of Object.entries({ local: 'ขาวชนะ', 'othello/local': 'ขาวชนะ', 'checkers/local': null, 'makruk/local': null, 'chess/local': 'ดำชนะ' })) {
  test(`${game}: the winner of two at one device is celebrated once, and not again after a reload`, async ({ page }) => {
    const seen = await cheers(page);
    await page.goto(`#/${game}`);
    await button(page, 'เริ่มเล่น').click();
    await resign(page);
    const title = (await page.getByTestId('result').textContent())!;
    await expect.poll(seen).toEqual({ words: [words ?? expect.stringMatching(/ชนะ$/)], sounds: 1 });
    expect(title).toContain((await seen()).words[0]!);
    const paper = page.getByTestId('win');
    await expect(paper).toHaveCSS('pointer-events', 'none');
    await expect(paper).toHaveCount(0, { timeout: 6000 });
    await page.reload();
    await expect(page.getByTestId('result')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await seen()).toEqual(NOTHING);
  });
}

test('losing to the computer is not celebrated, and leaving ends the paper', async ({ page }) => {
  const seen = await cheers(page);
  await page.goto('#/othello/ai');
  await button(page, 'เริ่มเล่น').click();
  await resign(page);
  await page.waitForTimeout(300);
  expect(await seen()).toEqual(NOTHING);
  await page.goto('#/othello/local');
  await button(page, 'เริ่มเล่น').click();
  await resign(page);
  await expect(page.getByTestId('win')).toBeVisible();
  await button(page, 'เล่นอีกครั้ง').click();
  await expect(page.getByTestId('win')).toHaveCount(0, { timeout: 1000 });
});

test('the sound and the animation follow the settings of the app', async ({ page }) => {
  const seen = await cheers(page);
  const game = async () => {
    await page.goto('#/othello/local');
    await page.reload();
    await button(page, 'เริ่มเล่น').click();
    await resign(page);
    await page.waitForTimeout(300);
    return seen();
  };
  await page.goto('#/settings');
  await page.getByRole('switch', { name: 'ภาพเคลื่อนไหว' }).click();
  expect(await game()).toEqual({ words: [], sounds: 1 });
  await page.goto('#/settings');
  await page.getByRole('switch', { name: 'ภาพเคลื่อนไหว' }).click();
  await page.getByRole('switch', { name: 'เสียง', exact: true }).click();
  expect(await game()).toEqual({ words: ['ขาวชนะ'], sounds: 0 });
});

test('bingo: the winner is celebrated after the last number has been spoken', async ({ page }) => {
  const seen = await cheers(page);
  await table(page, 'bingo', { places: 1, rules: { cards: 4, free: true, draw: 'manual', every: 5, marking: 'auto', claim: 'auto', confirm: 5, rounds: null, targets: ['line'], random: null, combine: 'any' } });
  await button(page, 'เริ่มออกเลข').click();
  const over = page.getByTestId('hand-result');
  for (let i = 0; i < 75 && !(await over.isVisible()); i++) await button(page, 'ออกเลขถัดไป').click({ timeout: 1000 }).catch(() => undefined);
  await expect(over).toBeVisible();
  expect(await seen()).toEqual(NOTHING);
  await expect.poll(seen).toEqual(WON);
});

/** Plays hands until one is won and one is not, and compares each with its account. */
const hands = async (page: Page, seen: () => Promise<typeof WON>, play: () => Promise<void>, next: RegExp) => {
  const results = new Set<boolean>();
  for (let i = 0; i < 12 && results.size < 2; i++) {
    const before = await seen();
    await play();
    const won = await gained(page);
    await expect.poll(async () => (await seen()).sounds - before.sounds).toBe(won ? 1 : 0);
    await page.waitForTimeout(200);
    expect((await seen()).words.length - before.words.length).toBe(won ? 1 : 0);
    results.add(won);
    const refill = button(page, 'เติมชิปฟรี');
    if (await refill.isVisible()) await refill.click();
    if (results.size < 2) await button(page, next).click();
  }
  expect([...results].sort()).toEqual([false, true]);
};
const NEXT = /^(เริ่มมือต่อไป|เริ่มเกมใหม่)$/;

test('poker: a hand is celebrated exactly when it brought chips', async ({ page }) => {
  test.setTimeout(120_000);
  const seen = await cheers(page);
  await table(page, 'poker', {});
  const [move, over] = [page.getByRole('button', { name: /^(Call|Check)/ }), page.getByTestId('hand-result')];
  await hands(page, seen, async () => {
    await expect(async () => {
      if (!(await over.isVisible())) await move.click({ timeout: 300 }).catch(() => undefined);
      expect(await over.isVisible()).toBe(true);
    }).toPass({ timeout: 40_000, intervals: [50] });
  }, NEXT);
});

test('pok deng: a round is celebrated exactly when it brought chips', async ({ page }) => {
  test.setTimeout(120_000);
  const seen = await cheers(page);
  await table(page, 'pokdeng', { rules: { stack: 1000, refill: true, min: 10, max: 10, rounds: null, dealer: 0, rotate: false, clockwise: true } });
  const over = page.getByTestId('hand-result');
  await hands(page, seen, async () => {
    await expect(async () => {
      for (const todo of [/^เปิดไพ่ใบที่/, 'จั่วไพ่'] as const) if (!(await over.isVisible())) await page.getByRole('button', { name: todo }).first().click({ timeout: 200 }).catch(() => undefined);
      expect(await over.isVisible()).toBe(true);
    }).toPass({ timeout: 40_000, intervals: [50] });
  }, NEXT);
});

test('dummy: a hand is celebrated exactly when it was won', async ({ page }) => {
  test.setTimeout(120_000);
  const seen = await cheers(page);
  await table(page, 'dummy', { rules: { mode: 'single', target: 500 } });
  const over = page.getByTestId('hand-result');
  for (let i = 0; i < 1500 && !(await over.isVisible()); i++) {
    await step(page);
    await page.waitForTimeout(30);
  }
  const mine = over.getByRole('listitem').filter({ hasText: 'ผู้ทดสอบ' });
  const [me, all] = [Number((await mine.locator('b').textContent())!.replace(/[+,]/g, '').replace('−', '-')), (await over.locator('b').allTextContents()).map((x) => Number(x.replace(/[+,]/g, '').replace('−', '-')))];
  await page.waitForTimeout(500);
  expect(await seen()).toEqual(me === Math.max(...all) ? WON : NOTHING);
});
