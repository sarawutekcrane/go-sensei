import { expect, test, type Page } from '@playwright/test';
import { SIZES, drawn } from './helpers.ts';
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
  await page.goto('#/dummy'); // The game's first screen offers the open table.
  await page.locator('.games .game-link').first().click();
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

test('every card of a full pile can be tapped, also the one after the head', async ({ page }) => {
  await start(page, { places: 2 });
  await expect(page.getByRole('button', { name: 'จั่วไพ่', exact: true })).toBeVisible({ timeout: 15_000 });
  await page.goto('licenses.txt'); // The table is not running here, so it can be changed.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => { const r = indexedDB.open('einsun-tables'); r.onsuccess = () => resolve(r.result); });
    const store = db.transaction(db.objectStoreNames[0]!, 'readwrite').objectStore(db.objectStoreNames[0]!);
    const [record] = await new Promise<{ table: { hand: { players: { seat: number }[] } } }[]>((resolve) => { const r = store.getAll(); r.onsuccess = () => resolve(r.result); });
    // Ten discards from the head, the jack of clubs. The ten of diamonds after it makes a set with the hand.
    Object.assign(record!.table.hand, { phase: 'draw', opening: false, turn: 0, head: 9, pile: [9, 21, 20, 27, 28, 12, 5, 4, 23, 8] });
    Object.assign(record!.table.hand.players.find((p) => p.seat === 0)!, { cards: [11, 34], born: true });
    await new Promise((resolve) => { store.put(record).onsuccess = resolve; });
    db.close();
  });
  await page.goto('#/dummy');
  await page.locator('.games .game-link').first().click();
  await page.locator('.pile .open').click();
  await page.locator('.card-choice').first().click();
  await expect(page.locator('[data-hand]')).toHaveCount(8);
});

test('the table fits every phone without scrolling', async ({ page }) => {
  await start(page, { places: 4 });
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await drawn(page);
    const over = await page.evaluate(() => [document.documentElement, document.querySelector('.felt')!, document.querySelector('.controls')!].map((e) => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]));
    expect(over.flat().every((n) => n <= 1), `${width}x${height}: ${over}`).toBe(true);
  }
});
