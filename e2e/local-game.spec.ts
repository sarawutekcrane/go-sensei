import { expect, test, type Page } from '@playwright/test';

/** Clicks an intersection by geometry, the way a finger would. */
async function tap(page: Page, x: number, y: number, size = 9) {
  const box = (await page.getByTestId('board').boundingBox())!;
  const span = size - 1 + 2.5;
  await page.mouse.click(box.x + ((x + 1.25) / span) * box.width, box.y + ((y + 1.25) / span) * box.height);
}

async function start(page: Page, opts: { size?: string; rules?: string } = {}) {
  await page.goto('');
  await page.getByRole('button', { name: 'เล่นสองคนในเครื่องเดียว' }).click();
  if (opts.size) await page.getByText(opts.size, { exact: true }).click();
  if (opts.rules) await page.getByText(opts.rules, { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.getByTestId('board')).toBeVisible();
}

const stone = (page: Page, name: string) => page.locator(`[data-stone="${name}"]`);

test('captures, enforces ko, undoes and survives a reload', async ({ page }) => {
  await start(page);
  // Builds a ko: Black at B9 A8 B7, White at C9 D8 C7 then B8, and Black takes B8 from C8.
  for (const [x, y] of [[1, 0], [2, 0], [0, 1], [3, 1], [1, 2], [2, 2], [8, 8], [1, 1], [2, 1]] as const) await tap(page, x, y);
  await expect(stone(page, 'W-B8')).toHaveCount(0);
  await expect(page.getByText('จับกิน 1')).toBeVisible();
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
  await page.getByRole('slider').fill('1');
  await expect(page.locator('[data-stone]')).toHaveCount(1);
  await page.goto('#/history');
  await expect(page.getByText('ขาวชนะ 7.5 แต้ม')).toBeVisible();
});

test('19x19 previews before placing and maps touches correctly while zoomed', async ({ page }) => {
  await start(page, { size: '19×19' });
  await tap(page, 15, 3, 19);
  await expect(page.locator('[data-stone]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'วางที่ Q16' })).toBeEnabled();
  await tap(page, 15, 3, 19);
  await expect(stone(page, 'B-Q16')).toBeVisible();
  await page.getByRole('button', { name: 'ขยายกระดาน' }).click();
  await page.waitForTimeout(100);
  await tap(page, 9, 9, 19);
  await page.getByRole('button', { name: 'วางที่ K10' }).click();
  await expect(stone(page, 'W-K10')).toBeVisible();
});

test('opens from cold and plays a game with the network off', async ({ page, context }) => {
  await page.goto('');
  await expect(page.getByText('ตัวเกมพร้อมเปิดแบบออฟไลน์แล้ว')).toBeVisible();
  await page.close();
  await context.setOffline(true);
  const cold = await context.newPage();
  await start(cold);
  await tap(cold, 4, 4);
  await expect(stone(cold, 'B-E5')).toBeVisible();
  await cold.reload();
  await expect(stone(cold, 'B-E5')).toBeVisible();
});

test('fits the viewport without sideways scrolling', async ({ page }) => {
  await start(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
