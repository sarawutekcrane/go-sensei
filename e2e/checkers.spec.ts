import { expect, test, type Page } from '@playwright/test';
import { GAME, at, play } from './checkers-moves.ts';

async function start(page: Page) {
  await page.goto('#/checkers/local');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.man')).toHaveCount(16);
}
const drag = async (page: Page, from: number, to: number) => {
  const [a, b] = [(await at(page, from).boundingBox())!, (await at(page, to).boundingBox())!];
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  await page.mouse.up();
};

test('two players on one device play a game with chains of captures and a king to its result', async ({ page }) => {
  await start(page);
  for (const [i, path] of GAME.entries()) {
    if (i === 5) {
      await expect(page.getByText('ดำต้องกิน')).toBeVisible();
      await at(page, 1).click();
      await expect(page.getByText('ต้องกินก่อน')).toBeVisible();
      await at(page, 26).click();
      await expect(page.locator('.next')).toHaveCount(1);
      await expect(page.locator('.end')).toHaveCount(1);
      await at(page, 26).click(); // Puts the piece down again.
      await expect(page.locator('.next')).toHaveCount(0);
    }
    await play(page, path);
    if (i === 5) await expect(page.locator('.man.B.king')).toHaveCount(1);
  }
  await expect(page.getByTestId('result')).toHaveText(/^ดำชนะ8–0$/);
  await expect(page.getByText(/กินหมดทุกตัว/)).toBeVisible();
});

test('pieces can be dragged, the board turned, the game continued later and a draw agreed', async ({ page }) => {
  await start(page);
  await drag(page, 51, 44);
  await expect(at(page, 44).locator('.man.W')).toBeVisible();
  await drag(page, 12, 28); // Not a move: the piece goes back.
  await expect(at(page, 12).locator('.man.B')).toBeVisible();
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByRole('button', { name: 'กลับด้านกระดาน' }).click();
  expect((await at(page, 12).boundingBox())!.y).toBeGreaterThan((await at(page, 44).boundingBox())!.y);
  await play(page, [12, 19]);
  await page.reload();
  await expect(at(page, 19).locator('.man.B')).toBeVisible();
  await page.getByRole('button', { name: 'ย้อน' }).click();
  await expect(at(page, 12).locator('.man.B')).toBeVisible();
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByRole('button', { name: 'ตกลงเสมอ' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'ตกลงเสมอ' }).click();
  await expect(page.getByTestId('result')).toContainText('เสมอ');
});

test('the AI answers without a network', async ({ page, context }) => {
  await page.goto('#/settings');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.locator('.offline-game', { hasText: 'หมากฮอสไทย' }).getByRole('button', { name: 'เก็บไว้' }).click();
  await expect(page.getByText('พร้อมเล่นออฟไลน์')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await page.goto('#/checkers/ai');
  await page.getByText('เต็มกำลัง').click();
  await page.getByText('เร็ว', { exact: true }).click();
  await page.getByText('ดำ', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.getByText('ตาของคุณ')).toBeVisible();
  await expect(page.locator('.square.last')).toHaveCount(2);
  await play(page, [12, 19]);
  await expect(at(page, 19).locator('.man.B')).toBeVisible();
  await expect(page.getByText('ตาของคุณ')).toBeVisible();
});

test('the board fills the screen without scrolling on every phone size', async ({ page }) => {
  await start(page);
  for (const path of GAME.slice(0, 5)) await play(page, path);
  await expect(page.getByText('ดำต้องกิน')).toBeVisible();
  for (const [width, height] of [[320, 568], [375, 667], [390, 844], [430, 932], [568, 320], [667, 375], [932, 430]] as const) {
    await page.setViewportSize({ width, height });
    const size = await page.evaluate(() => {
      const b = document.querySelector('.squares')!.getBoundingClientRect();
      const undo = [...document.querySelectorAll('.tools .btn')].at(-1)!.getBoundingClientRect();
      const d = document.documentElement;
      return { board: b.width, tall: d.scrollHeight - innerHeight, wide: d.scrollWidth - innerWidth, inside: b.left >= 0 && b.right <= innerWidth + 0.5 && undo.bottom <= innerHeight + 0.5 };
    });
    expect(size, `${width}×${height}`).toMatchObject({ tall: 0, wide: 0, inside: true });
    expect(size.board, `${width}×${height}`).toBeGreaterThanOrEqual(Math.min(width, height) - 4);
  }
});
