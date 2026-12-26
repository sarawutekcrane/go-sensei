import { expect, test, type Page } from '@playwright/test';
import { step } from './dummy-moves.ts';

const start = async (page: Page, options: object = {}) => {
  await page.goto('');
  await page.evaluate((o) => localStorage.setItem('einsun-dummy-options', JSON.stringify({ speed: 'fast', ...o })), options);
  await page.goto('#/dummy/ai');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.getByTestId('hand')).toBeVisible();
};
const hand = (page: Page) => page.locator('[data-hand]').evaluateAll((all) => all.map((e) => Number((e as HTMLElement).dataset.hand)));

test('a whole round against computer players ends with an account for everyone', async ({ page }) => {
  test.setTimeout(120_000);
  await start(page, { places: 2, rules: { mode: 'single', target: 500 } });
  await expect(page.locator('[data-hand]')).toHaveCount(11);
  await page.goto('#/'); // The home page offers the open table.
  await page.getByRole('button', { name: /เล่นเกมที่ค้างไว้ต่อ/ }).click();
  await expect(page.getByTestId('hand')).toBeVisible();
  await page.reload();
  const over = page.getByTestId('hand-result');
  for (let i = 0; i < 1500 && !(await over.isVisible()); i++) {
    await step(page);
    await page.waitForTimeout(30);
  }
  await expect(over.getByRole('listitem')).toHaveCount(2);
  await expect(over).toContainText('บนโต๊ะ');
  await page.getByRole('button', { name: 'เริ่มเกมใหม่' }).click();
  await expect(page.getByRole('heading', { name: 'มือที่ 2' })).toBeVisible();
  await expect(page.getByTestId('seat-1')).toContainText('0 แต้ม');
});

test('the hand is sorted by rank or suit, and cards are moved by dragging', async ({ page }) => {
  await start(page, { places: 4 });
  const first = await hand(page);
  expect(first).toEqual([...first].sort((a, b) => (a % 13) - (b % 13) || a - b));
  await page.getByRole('button', { name: 'เรียงดอก' }).click();
  await expect.poll(() => hand(page)).toEqual([...first].sort((a, b) => a - b));
  const before = await hand(page);
  await page.waitForTimeout(300); // The cards glide to their places.
  const box = async (i: number) => (await page.locator('[data-hand]').nth(i).boundingBox())!;
  const [from, to] = [await box(0), await box(3)];
  await page.mouse.move(from.x + 8, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 20, { steps: 4 });
  await page.mouse.move(to.x + 8, to.y + 20, { steps: 8 });
  await page.mouse.up();
  const after = await hand(page);
  expect(after.indexOf(before[0]!)).toBe(3);
  expect([...after].sort()).toEqual([...before].sort());
  await page.waitForTimeout(100);
  await expect(page.locator('.hand-cards .on')).toHaveCount(0); // Moving a card does not mark it.
});

test('only allowed actions can be pressed', async ({ page }) => {
  await start(page, { places: 2 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('จั่วไพ่')).toBeVisible({ timeout: 15_000 });
  await expect(button('ทิ้งไพ่')).toHaveCount(0);
  await button('จั่วไพ่').click();
  await expect(page.locator('[data-hand]')).toHaveCount(12);
  await expect(button('ลงไพ่')).toBeDisabled();
  await expect(button('ทิ้งไพ่')).toBeDisabled();
  await page.locator('[data-hand]').nth(2).click();
  await expect(button('ทิ้งไพ่')).toBeEnabled();
  await page.locator('[data-hand]').nth(4).click();
  await expect(button('ทิ้งไพ่')).toBeDisabled();
});

test('the table fits every phone without scrolling', async ({ page }) => {
  await start(page, { places: 4 });
  for (const [width, height] of [[320, 568], [375, 667], [430, 932], [568, 320], [844, 390], [932, 430]] as const) {
    await page.setViewportSize({ width, height });
    const over = await page.evaluate(() => [document.documentElement, document.querySelector('.felt')!, document.querySelector('.controls')!].map((e) => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]));
    expect(over.flat().every((n) => n <= 0), `${width}x${height}: ${over}`).toBe(true);
  }
});
