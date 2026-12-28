import { expect, test, type Page } from '@playwright/test';
import { stone, tap } from './helpers.ts';

const NAMES = ['หมากล้อม', 'โอเทลโล', 'หมากฮอสไทย', 'หมากรุกไทย', 'หมากรุกสากล', 'โป๊กเกอร์', 'ไพ่ดัมมี่ไทย', 'ป๊อกเด้ง', 'บิงโก'];
const UNFINISHED = 'มีเกมค้างอยู่';
const tile = (page: Page, name: string) => page.locator('.game-tile', { hasText: name });

const startGo = async (page: Page) => {
  await page.goto('#/local');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await tap(page, 4, 4);
  await expect(stone(page, 'B-E5')).toBeVisible();
};

test('the home page shows nine icons in order, opens a game and marks an unfinished one', async ({ page }) => {
  await page.goto('');
  await expect(page).toHaveTitle('EinsUn Game Center');
  for (const [i, name] of NAMES.entries()) await expect(page.locator('.game-tile').nth(i)).toContainText(name);
  await expect(page.locator('.game-tile svg')).toHaveCount(9);
  await expect(page.getByLabel(UNFINISHED)).toHaveCount(0);
  await tile(page, 'หมากล้อม').click();
  await expect(page).toHaveURL(/#\/go$/);
  await startGo(page);
  await page.goto('#/');
  await expect(tile(page, 'หมากล้อม').getByLabel(UNFINISHED)).toBeVisible();
  await tile(page, 'หมากล้อม').click();
  await page.getByRole('button', { name: /เล่นเกมที่ค้างไว้ต่อ/ }).click();
  await expect(stone(page, 'B-E5')).toBeVisible();
  await page.goto('#/');
  await page.getByRole('button', { name: 'ตั้งค่า' }).click();
  await expect(page).toHaveURL(/#\/settings$/);
});

test('an opened game is stored for offline play, but Go is not', async ({ page, context }) => {
  const stored = (game: string) => page.evaluate(async (g) => {
    const urls = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) urls.push(r.url);
    return urls.filter((u) => new RegExp(`/${g}-[^/]*\\.js$`).test(u)).length;
  }, game);
  await page.goto('licenses.txt'); // A page of the site that does not start the service worker.
  await page.evaluate(async () => (await caches.open('go-sensei-packs')).put('/go-sensei/__pack/go', new Response(''))); // As earlier versions left it.
  await page.goto('');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await startGo(page);
  await page.goto('#/othello');
  await expect(page.getByRole('button', { name: 'เล่นกับ AI' })).toBeVisible();
  await page.goto('#/settings');
  await expect(page.getByText('พร้อมเล่นออฟไลน์')).toHaveCount(1);
  await expect(page.locator('.offline-game')).toHaveCount(8);
  expect([await stored('go'), await stored('othello')]).toEqual([0, 1]);

  await (await context.newCDPSession(page)).send('Network.clearBrowserCache'); // GitHub Pages lets the browser keep files for ten minutes.
  await context.setOffline(true);
  await page.goto('#/');
  await page.reload();
  await tile(page, 'โอเทลโล').click();
  await expect(page.getByRole('button', { name: 'เล่นกับ AI' })).toBeVisible();
  await page.goto('#/');
  await tile(page, 'หมากล้อม').click();
  await expect(page.getByRole('alert')).toContainText('เปิดเกมนี้ไม่ได้');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'ลองใหม่' }).click();
  await page.getByRole('button', { name: /เล่นเกมที่ค้างไว้ต่อ/ }).click(); // The saved game is still there.
  await expect(stone(page, 'B-E5')).toBeVisible();
  await page.goto('#/settings');
  await page.getByRole('button', { name: 'เอาออก' }).click();
  await expect(page.getByText('พร้อมเล่นออฟไลน์')).toHaveCount(0);
  expect(await stored('othello')).toBe(0);
});

test('old links to removed screens open Go', async ({ page }) => {
  for (const old of ['learn', 'puzzles/capture-three', 'offline-ai']) {
    await page.goto(`#/${old}`);
    await expect(page.getByRole('button', { name: 'เล่นกับ AI' })).toBeVisible();
  }
});
