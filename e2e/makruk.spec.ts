import { expect, test, type Page } from '@playwright/test';
import { at, play } from './checkers-moves.ts';
import { MATE, NO_BIA } from './makruk-moves.ts';

async function start(page: Page) {
  await page.goto('#/makruk/local');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.squares .thai')).toHaveCount(32);
}

test('two players on one device play to mate, with checks shown and taken pieces listed', async ({ page }) => {
  await start(page);
  let checks = 0;
  for (const path of MATE.slice(0, -1)) {
    await play(page, path);
    checks += await page.locator('.in-check').count();
  }
  expect(checks).toBeGreaterThan(0);
  await play(page, MATE.at(-1)!);
  await expect(page.getByTestId('result')).toHaveText('ดำชนะ');
  await expect(page.getByText(/รุกจน/)).toBeVisible();
  await expect(page.locator('.taken svg')).toHaveCount(32 - (await page.locator('.squares .thai').count()));
});

test('the weaker side starts, sees and stops the board count', async ({ page }) => {
  await start(page);
  for (const path of NO_BIA) await play(page, path);
  await page.getByRole('button', { name: 'เริ่มนับศักดิ์กระดาน' }).click();
  await expect(page.getByText('ศักดิ์กระดาน 0/64')).toBeVisible();
  await expect(page.getByText('ตาของขาว')).toBeVisible();
  await play(page, [59, 51]);
  await expect(page.getByText('ศักดิ์กระดาน 1/64')).toBeVisible();
  await expect(page.getByRole('button', { name: 'หยุดนับ' })).toHaveCount(0); // Only on the counting side's turn.
  await page.getByRole('button', { name: 'ย้อน' }).click();
  await page.getByRole('button', { name: 'หยุดนับ' }).click();
  await expect(page.getByText(/ศักดิ์กระดาน \d/)).toHaveCount(0);
});

test('the AI answers without a network', async ({ page, context }) => {
  await page.goto('#/settings');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.locator('.offline-game', { hasText: 'หมากรุกไทย' }).getByRole('button', { name: 'เก็บไว้' }).click();
  await expect(page.getByText('พร้อมเล่นออฟไลน์')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await page.goto('#/makruk/ai');
  await page.getByText('เต็มกำลัง').click();
  await page.getByText('เร็ว', { exact: true }).click();
  await page.getByText('ขาว', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await play(page, [43, 35]);
  await expect(at(page, 35).locator('.thai.W')).toBeVisible();
  await expect(page.getByText('ตาของ AI')).toBeVisible();
  await expect(page.getByText('ตาของคุณ')).toBeVisible();
  await expect(at(page, 35)).not.toHaveClass(/last/);
});

test('the board fills the screen without scrolling on every phone size', async ({ page }) => {
  await start(page);
  for (const path of NO_BIA) await play(page, path); // The fullest screen: 17 taken pieces and two buttons.
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [568, 320], [667, 375], [932, 430]] as const) {
    await page.setViewportSize({ width, height });
    const size = await page.evaluate(() => {
      const b = document.querySelector('.squares')!.getBoundingClientRect();
      const end = document.querySelector('.taken')!.getBoundingClientRect();
      const d = document.documentElement;
      return { board: b.width, tall: d.scrollHeight - innerHeight, wide: d.scrollWidth - innerWidth, inside: b.left >= 0 && b.right <= innerWidth + 0.5 && end.bottom <= innerHeight + 0.5 };
    });
    expect(size, `${width}×${height}`).toMatchObject({ tall: 0, wide: 0, inside: true });
    expect(size.board, `${width}×${height}`).toBeGreaterThanOrEqual(Math.min(width, height) - 4);
  }
});
