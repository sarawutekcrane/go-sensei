import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('a nickname is asked for once before the first game, and checked', async ({ page }) => {
  await page.goto('#/othello/local');
  const field = page.getByLabel('ชื่อเล่น');
  const save = page.getByRole('button', { name: 'ใช้ชื่อนี้' });
  await expect(page.getByRole('heading', { name: 'ตั้งชื่อเล่นก่อนเล่น' })).toBeVisible();
  for (const [name, problem] of [['', 'กรุณาใส่ชื่อเล่น'], ['ก ข', 'ใช้ได้เฉพาะตัวอักษร'], ['ab!', 'ใช้ได้เฉพาะตัวอักษร'], ['😀', 'ใช้ได้เฉพาะตัวอักษร'], ['Somchai12', 'ยาวเกิน 8']] as const) {
    await field.fill(name);
    await save.click();
    await expect(page.getByRole('alert')).toContainText(problem);
    await expect(field).toHaveValue(name);
  }
  await field.fill('น้ำผึ้ง');
  await save.click();
  // The page that was asked for opens at once, and no other game asks again.
  await expect(page.getByRole('button', { name: 'เริ่มเล่น' })).toBeVisible();
  await page.goto('#/poker');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'โป๊กเกอร์' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'ชื่อเล่น น้ำผึ้ง' })).toBeVisible();
});

test('the nickname can be changed on the first page, and a spoilt one is asked for again', async ({ page }) => {
  await page.goto('#/');
  await page.getByRole('button', { name: 'ชื่อเล่น ยังไม่ได้ตั้ง' }).click();
  await page.getByLabel('ชื่อเล่น', { exact: true }).fill('A1');
  await page.getByRole('button', { name: 'ใช้ชื่อนี้' }).click();
  await expect(page.getByRole('button', { name: 'ชื่อเล่น A1' })).toBeVisible();
  await page.evaluate(() => localStorage.setItem('einsun-nickname', '<b>x</b>'));
  await page.goto('#/go');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'ตั้งชื่อเล่นก่อนเล่น' })).toBeVisible();
});

test('there is no way into accounts, friends, rankings or statistics', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('einsun-nickname', 'A1'));
  const asked: string[] = [];
  page.on('request', (r) => asked.push(new URL(r.url()).hostname));
  for (const path of ['account', 'friends', 'ranking', 'ranking/go', 'player/ABCDE23456', 'admin']) {
    await page.goto(`#/${path}`);
    await expect(page.locator('.game-grid'), path).toBeVisible();
  }
  await expect(page.getByText(/เข้าสู่ระบบ|ตารางอันดับ|สถิติ|Ranked/)).toHaveCount(0);
  await page.goto('#/othello/online');
  await expect(page.getByText(/เข้าสู่ระบบ|Ranked|ฝีมือใกล้กัน/)).toHaveCount(0);
  expect(asked.filter((h) => h.includes('google'))).toEqual([]);
});

test('the nickname page and the first pages fit small phones', async ({ page }) => {
  for (const [width, height] of [[320, 568], [568, 320], [430, 932]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => localStorage.clear()).catch(() => undefined);
    await page.goto('./');
    await page.goto('#/dummy');
    await expect(page.getByLabel('ชื่อเล่น')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByLabel('ชื่อเล่น').fill('WWWWWWWW');
    await page.getByRole('button', { name: 'ใช้ชื่อนี้' }).click();
    for (const path of ['dummy', 'makruk', 'go', '']) {
      await page.goto(`#/${path}`);
      await expect(page.getByRole('button', { name: 'ชื่อเล่น WWWWWWWW' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} at ${width}`).toBe(true);
    }
  }
});
