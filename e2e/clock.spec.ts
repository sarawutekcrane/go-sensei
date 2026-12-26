import { expect, test, type Page } from '@playwright/test';
import { stone, tap } from './helpers.ts';

/** One minute each, then three periods of 30 seconds, on a clock the test controls. */
async function start(page: Page, mode: string) {
  await page.clock.install();
  await page.goto('#/go');
  await page.getByRole('button', { name: mode }).click();
  await page.getByText('จับเวลา', { exact: true }).click();
  await page.getByLabel('เวลาหลักของแต่ละฝ่าย').selectOption('1');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.getByTestId('board')).toBeVisible();
}

test('a timed game counts down, keeps its time when left, and is lost when the time runs out', async ({ page }) => {
  await start(page, 'เล่นสองคนในเครื่องเดียว');
  const black = page.getByTestId('clock-B');
  const white = page.getByTestId('clock-W');
  await page.clock.runFor(20_000); // First turns are free.
  await expect(black).toContainText('1:00');
  await tap(page, 4, 4);
  await tap(page, 2, 2);
  await expect(stone(page, 'W-C7')).toBeVisible();
  await expect(black).toHaveClass(/running/); // Moving the test's clock before this would skip the time.
  await page.clock.runFor(20_000);
  await expect(black).toContainText(/0:(3\d|40)/);
  await expect(white).toContainText('1:00');

  await page.getByRole('button', { name: 'หน้าแรก' }).click();
  await expect(black).toHaveCount(0);
  await page.clock.runFor(120_000); // Nobody loses while the game is closed.
  await page.getByRole('button', { name: 'เล่นเกมที่ค้างไว้ต่อ' }).click();
  await expect(black).toContainText(/0:(3\d|40)/);
  await page.reload();
  await expect(black).toContainText(/0:(3\d|40)/);

  await tap(page, 6, 6);
  await expect(stone(page, 'B-G3')).toBeVisible();
  await expect(white).toHaveClass(/running/);
  await page.clock.runFor(65_000);
  await expect(white).toContainText(/:\d\d3 ช่วง/);
  await page.clock.runFor(30_000);
  await expect(white).toContainText(/:\d\d2 ช่วง/);
  await page.clock.runFor(60_000);
  await expect(page.getByTestId('result')).toHaveText('ดำชนะ อีกฝ่ายหมดเวลา');
  await page.goto('#/history');
  await expect(page.getByText('ดำชนะ อีกฝ่ายหมดเวลา')).toBeVisible();
});

test('against AI only the player is timed', async ({ page }) => {
  await start(page, 'เล่นกับ AI');
  await expect(page.getByTestId('clock-W')).toHaveCount(0);
  await tap(page, 4, 4);
  await expect(async () => {
    await page.clock.runFor(100); // The engine runs in a worker, but its reply may use timers.
    await expect(page.locator('[data-stone]')).toHaveCount(2, { timeout: 200 });
  }).toPass();
  await expect(page.getByTestId('clock-B')).toHaveClass(/running/);
  await page.clock.runFor(30_000);
  await expect(page.getByTestId('clock-B')).toContainText(/0:(2|3)\d/);
  await page.clock.runFor(125_000);
  await expect(page.getByTestId('result')).toHaveText('ขาวชนะ อีกฝ่ายหมดเวลา');
});
