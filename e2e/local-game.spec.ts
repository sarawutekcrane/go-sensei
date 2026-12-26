import { expect, test, type Page } from '@playwright/test';
import { stone, tap } from './helpers.ts';

async function start(page: Page, opts: { size?: string; rules?: string; timed?: boolean } = {}) {
  await page.goto('#/go');
  await page.getByRole('button', { name: 'เล่นสองคนในเครื่องเดียว' }).click();
  if (opts.size) await page.getByText(opts.size, { exact: true }).click();
  if (opts.rules) await page.getByText(opts.rules, { exact: true }).click();
  if (opts.timed) await page.getByText('จับเวลา', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.getByTestId('board')).toBeVisible();
}

test('captures, enforces ko, undoes and survives a reload', async ({ page }) => {
  await start(page);
  // Builds a ko: Black at B9 A8 B7, White at C9 D8 C7 then B8, and Black takes B8 from C8.
  for (const [x, y] of [[1, 0], [2, 0], [0, 1], [3, 1], [1, 2], [2, 2], [8, 8], [1, 1], [2, 1]] as const) await tap(page, x, y);
  await expect(stone(page, 'W-B8')).toHaveCount(0);
  await expect(page.getByLabel('จับกิน 1')).toBeVisible();
  await tap(page, 1, 1);
  await expect(page.getByText(/ติดโค/)).toBeVisible();
  await page.reload();
  await expect(stone(page, 'B-C8')).toBeVisible();
  await expect(page.getByText('ตาของขาว')).toBeVisible();
  await page.getByRole('button', { name: 'ย้อน' }).click();
  await expect(stone(page, 'W-B8')).toBeVisible();
});

test('finishes a Japanese game by agreement and replays it', async ({ page }) => {
  await start(page, { rules: 'ญี่ปุ่น' });
  for (let y = 0; y < 9; y++) {
    await tap(page, 3, y);
    await tap(page, 5, y);
  }
  await tap(page, 8, 4); // A Black stone that will be agreed dead.
  await page.getByRole('button', { name: 'ผ่านตา' }).click();
  await page.getByRole('button', { name: 'ผ่านตา' }).click();
  await tap(page, 8, 4);
  const total = page.getByTestId('score').locator('tfoot td');
  await expect(total).toHaveText(['27', '34.5']); // 27 territory + 1 prisoner + 6.5 komi
  await page.getByRole('button', { name: 'ดำยอมรับ' }).click();
  await page.getByRole('button', { name: 'ขาวยอมรับ' }).click();
  await expect(page.getByTestId('result')).toHaveText('ขาวชนะ 7.5 แต้ม');
  await page.getByRole('button', { name: 'ดูรีเพลย์' }).click();
  await page.getByRole('slider').fill('1');
  await expect(page.locator('[data-stone]')).toHaveCount(1);
  await page.goto('#/history');
  await expect(page.getByText('ขาวชนะ 7.5 แต้ม')).toBeVisible();
});

test('19x19 previews before placing and maps touches correctly while zoomed', async ({ page }) => {
  await start(page, { size: '19×19' });
  await tap(page, 15, 3);
  await expect(page.locator('[data-stone]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'วางที่ Q16' })).toBeEnabled();
  await tap(page, 15, 3);
  await expect(stone(page, 'B-Q16')).toBeVisible();
  await page.getByRole('button', { name: 'ขยายกระดาน' }).click();
  await page.waitForTimeout(100);
  await tap(page, 9, 9);
  await page.getByRole('button', { name: 'วางที่ K10' }).click();
  await expect(stone(page, 'W-K10')).toBeVisible();
});

test('opens from cold and plays a game with the network off', async ({ page, context }) => {
  await page.goto('#/go');
  await expect(page.getByText('เกมนี้เล่นแบบออฟไลน์ได้แล้ว')).toBeVisible();
  await page.close();
  await context.setOffline(true);
  const cold = await context.newPage();
  await start(cold);
  await tap(cold, 4, 4);
  await expect(stone(cold, 'B-E5')).toBeVisible();
  await cold.reload();
  await expect(stone(cold, 'B-E5')).toBeVisible();
});

test('the in-game menu changes the display without touching the match', async ({ page }) => {
  await start(page);
  await tap(page, 4, 4);
  await page.getByRole('button', { name: 'เมนู' }).click();
  const sheet = page.getByRole('dialog', { name: 'เมนู' });
  await sheet.getByRole('group', { name: 'พิกัดข้างกระดาน' }).getByText('ปิด', { exact: true }).click();
  await sheet.getByText('มืด').click();
  await sheet.getByRole('button', { name: 'เสร็จ' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(stone(page, 'B-E5')).toBeVisible();
  await tap(page, 2, 2); // The wider board without coordinates must still map touches correctly.
  await expect(stone(page, 'W-C7')).toBeVisible();
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-stone]')).toHaveCount(2);
});

test('pinching zooms the board and touches still land on the right point', async ({ page, context }) => {
  await start(page, { size: '19×19' });
  const box = (await page.getByTestId('board').boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', gap?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: gap ? [{ x: cx - gap, y: cy, id: 0 }, { x: cx + gap, y: cy, id: 1 }] : [] });
  await touch('touchStart', 40);
  for (const gap of [50, 60, 70, 80]) await touch('touchMove', gap);
  await touch('touchEnd');
  const zoomed = (await page.getByTestId('board').boundingBox())!;
  expect(zoomed.width / box.width).toBeCloseTo(2, 1);
  expect(zoomed.x + zoomed.width / 2).toBeCloseTo(cx, -1); // The pinched point stays put.
  await tap(page, 10, 8);
  await expect(page.getByRole('button', { name: 'วางที่ L11' })).toBeEnabled();
});

const PORTRAIT = [[320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [768, 1024]] as const;
const LANDSCAPE = [[568, 320], [667, 375], [844, 390], [915, 412], [932, 430], [1280, 800]] as const;
for (const [width, height] of [...PORTRAIT, ...LANDSCAPE]) {
  test(`the board fills a ${width}x${height} screen with every control visible, clocks included`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page, { size: '19×19', timed: true });
    const box = (await page.getByTestId('board').boundingBox())!;
    // Portrait: full width, or all the height left on tablets. Landscape: full height.
    if (width < 500) expect(box.width).toBeGreaterThanOrEqual(width * 0.98);
    else expect(Math.max(box.width / width, box.height / height)).toBeGreaterThan(width > height ? 0.9 : 0.8);
    const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
    expect(overflow.every((n) => n <= 0)).toBe(true);
    for (const name of ['ผ่านตา', 'ย้อน', 'ขยายกระดาน', /^วางที่/, 'เมนู', 'หน้าแรก']) {
      await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 });
    }
    // The outermost points must be reachable.
    for (const [x, y, label] of [[0, 0, 'A19'], [18, 18, 'T1']] as const) {
      await tap(page, x, y);
      await expect(page.getByRole('button', { name: `วางที่ ${label}` })).toBeEnabled();
    }
    for (const path of ['', '#/local', '#/settings', '#/history']) {
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}

const sgf = (name: string, text: string) => ({ name, mimeType: 'application/x-go-sgf', buffer: Buffer.from(text) });

test('imports an SGF for replay, lets play continue, and explains a refused file', async ({ page }) => {
  await page.goto('#/history');
  const file = page.getByTestId('sgf-file');
  await file.setInputFiles(sgf('bad.sgf', '(;GM[1]SZ[9]RU[Chinese]KM[7.5];B[ee];W[ee])'));
  await expect(page.getByRole('alert')).toContainText('ตาที่ 2');
  await file.setInputFiles(sgf('good.sgf', '(;GM[1]SZ[9]RU[Chinese]KM[7.5];B[ee];W[cc](;B[gg])(;B[cg]))'));
  await expect(page.getByText('นำเข้าเฉพาะแนวหลัก')).toBeVisible();
  await page.getByRole('button', { name: 'เปิดเกม' }).click();
  await page.getByRole('slider').fill('3');
  await expect(stone(page, 'B-G3')).toBeVisible();
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'กลับ' }).click();
  await expect(page.getByText('เกมจากไฟล์ SGF')).toBeVisible();
  await page.goto('#/go'); // Only the player's own games are offered to continue.
  await expect(page.getByRole('button', { name: 'เล่นกับ AI' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'เล่นเกมที่ค้างไว้ต่อ' })).toHaveCount(0);
  await page.goto('#/history');
  await page.getByRole('button', { name: /เกมจากไฟล์ SGF/ }).click();
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByRole('button', { name: 'เล่นต่อจากตาสุดท้าย' }).click();
  await expect(stone(page, 'B-G3')).toBeVisible();
  await expect(page.getByRole('slider')).toHaveCount(0);
  await tap(page, 2, 6);
  await expect(stone(page, 'W-C3')).toBeVisible();
});
