import { expect, test, type Page } from '@playwright/test';
import { at, line, play } from './moves.ts';

async function start(page: Page) {
  await page.goto('#/chess/local');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.squares .staunton')).toHaveCount(32);
}

test('two players on one device play to mate', async ({ page }) => {
  await start(page);
  for (const m of line('f2f3 e7e5 g2g4 d8h4')) await play(page, m);
  await expect(page.getByTestId('result')).toHaveText('ดำชนะ');
  await expect(page.locator('.in-check')).toHaveCount(1);
});

test('a pawn becomes the chosen piece, the king castles, and material is shown', async ({ page }) => {
  await start(page);
  for (const m of line('a2a4 b7b5 a4b5 a7a6 b5a6 g8f6 a6a7 g7g6')) await play(page, m);
  await expect(page.locator('.taken b')).toHaveText('+2');
  await play(page, line('a7b8')[0]!);
  await page.getByRole('dialog').getByRole('button', { name: 'ไนต์' }).click();
  await expect(page.getByRole('button', { name: /^b8 ไนต์ ขาว/ })).toBeVisible();
  for (const m of line('f8g7 b1c3 e8g8')) await play(page, m);
  await expect(page.getByRole('button', { name: /^f8 รูก ดำ/ })).toBeVisible();
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByRole('switch', { name: 'แสดงผลต่างแต้มหมาก' }).uncheck();
  await page.getByRole('switch', { name: 'แสดงพิกัด' }).uncheck();
  await page.getByRole('button', { name: 'เสร็จ' }).click();
  await expect(page.locator('.taken b')).toHaveCount(0);
  await expect(page.locator('.rank')).toHaveCount(0);
});

test('a draw can be claimed at the third repetition', async ({ page }) => {
  await start(page);
  for (const m of line('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1')) await play(page, m);
  await expect(page.getByRole('button', { name: 'ขอเสมอตามกติกา' })).toHaveCount(0);
  await play(page, line('f6g8')[0]!);
  await page.getByRole('button', { name: 'ขอเสมอตามกติกา' }).click();
  await expect(page.getByTestId('result')).toHaveText('เสมอ');
});

test('Stockfish answers without a network', async ({ page, context }) => {
  await page.goto('#/settings');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.locator('.offline-game', { hasText: 'หมากรุกสากล' }).getByRole('button', { name: 'เก็บไว้' }).click();
  await expect(page.getByText('พร้อมเล่นออฟไลน์')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await page.goto('#/chess/ai');
  await page.getByText('เต็มกำลัง').click();
  await page.getByText('เร็ว', { exact: true }).click();
  await page.getByText('ดำ', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.square.last')).toHaveCount(2);
  await expect(page.getByText('ตาของคุณ')).toBeVisible();
  await play(page, line('a7a6')[0]!);
  await expect(at(page, 16).locator('.staunton.B')).toBeVisible();
  await expect(at(page, 16)).not.toHaveClass(/last/);
  await expect(page.getByText('ตาของคุณ')).toBeVisible();
  await page.getByRole('button', { name: 'เมนู' }).click();
  await expect(page.getByText(/Stockfish 19 Lite · ระดับ 5/)).toBeVisible();
});

test('the board fills the screen without scrolling on every phone size', async ({ page }) => {
  await start(page);
  for (const m of line('a2a4 b7b5 a4b5 a7a6 b5a6')) await play(page, m);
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
