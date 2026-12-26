import { expect, test } from '@playwright/test';
import { stone, tap } from './helpers.ts';

test('a lesson corrects mistakes, accepts the answer and records progress offline', async ({ page, context }) => {
  await page.goto('#/go');
  await expect(page.getByText('เกมนี้เล่นแบบออฟไลน์ได้แล้ว')).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'บทเรียน' }).click();
  await page.getByRole('button', { name: /วางหมาก/ }).click();
  await page.getByRole('button', { name: 'ถัดไป' }).click();
  const finish = page.getByRole('button', { name: 'จบบทเรียน' });
  await expect(finish).toBeDisabled();
  await tap(page, 0, 0);
  await expect(page.getByText('ยังไม่ใช่ ลองใหม่ได้เลย')).toBeVisible();
  await tap(page, 4, 4);
  await expect(stone(page, 'B-E5')).toBeVisible();
  await finish.click();
  await expect(page.getByText('ผ่านแล้ว 1 จาก 11')).toBeVisible();
  await page.reload();
  await expect(page.getByText('ผ่านแล้ว 1 จาก 11')).toBeVisible();
});

test('a puzzle shows its follow-up and fits every phone width', async ({ page }) => {
  await page.goto('#/puzzles/corner-atari');
  await tap(page, 3, 0);
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'ดูตาต่อไป' }).click();
  await expect(page.locator('[data-stone^="W-"]')).toHaveCount(0);
  for (const width of [320, 375, 390, 430]) {
    await page.setViewportSize({ width, height: 700 });
    const box = (await page.getByTestId('board').boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(width * 0.98);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
