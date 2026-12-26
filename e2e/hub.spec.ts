import { expect, test, type Page } from '@playwright/test';
import { stone, tap } from './helpers.ts';

const startGo = async (page: Page) => {
  await page.goto('#/local');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await tap(page, 4, 4);
  await expect(stone(page, 'B-E5')).toBeVisible();
};

test('the home page lists every game, opens Go and continues an unfinished game', async ({ page }) => {
  await page.goto('');
  await expect(page).toHaveTitle('EinsUn Game Center');
  await expect(page.getByRole('heading', { name: 'EinsUn Game Center' })).toBeVisible();
  for (const name of ['โอเทลโล', 'หมากฮอสไทย', 'หมากรุกไทย', 'หมากรุกสากล', 'โป๊กเกอร์', 'ไพ่ดัมมี่ไทย']) await expect(page.getByText(name, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /เล่นเกมที่ค้างไว้ต่อ/ })).toHaveCount(0);
  await page.getByRole('button', { name: /หมากล้อม/ }).click();
  await expect(page).toHaveURL(/#\/go$/);
  await startGo(page);
  await page.goto('#/');
  await page.getByRole('button', { name: /เล่นเกมที่ค้างไว้ต่อ/ }).click();
  await expect(stone(page, 'B-E5')).toBeVisible();
  await page.getByRole('button', { name: 'หน้าแรก' }).click();
  await expect(page).toHaveURL(/#\/go$/);
});

test('only an opened game is stored for offline play, and it can be removed without losing saved games', async ({ page, context }) => {
  const packs = () => page.evaluate(async () => {
    const urls = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) urls.push(r.url);
    return urls.filter((u) => /\/go-[^/]*\.js$/.test(u)).length;
  });
  await page.goto('#/settings');
  await expect(page.getByText('ยังไม่ได้เก็บไว้ในเครื่อง').first()).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(await packs()).toBe(0);
  await startGo(page);
  await page.goto('#/settings');
  await expect(page.getByText('พร้อมเล่นออฟไลน์')).toBeVisible();
  expect(await packs()).toBe(1);
  await page.getByRole('button', { name: 'เอาออก' }).first().click();
  await expect(page.getByText('พร้อมเล่นออฟไลน์')).toHaveCount(0);
  expect(await packs()).toBe(0);

  await (await context.newCDPSession(page)).send('Network.clearBrowserCache'); // GitHub Pages lets the browser keep files for ten minutes.
  await context.setOffline(true);
  await page.goto('#/');
  await page.reload();
  await page.getByRole('button', { name: /หมากล้อม/ }).click();
  await expect(page.getByRole('alert')).toContainText('เปิดเกมนี้ไม่ได้');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'ลองใหม่' }).click();
  await page.goto('#/');
  await page.getByRole('button', { name: /เล่นเกมที่ค้างไว้ต่อ/ }).click();
  await expect(stone(page, 'B-E5')).toBeVisible();
});

test('a player from before the game center keeps Go offline without opening it again', async ({ page, context }) => {
  await page.goto('licenses.txt'); // A page of the site that does not start the service worker.
  await page.evaluate(() => caches.open('go-sensei-shell-000000000000'));
  await page.goto('');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.goto('#/go');
  await page.reload();
  await expect(page.getByText('ออฟไลน์อยู่')).toBeVisible();
  await startGo(page);
});
