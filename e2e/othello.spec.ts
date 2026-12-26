import { expect, test, type Page } from '@playwright/test';

const square = (page: Page, name: string) => page.locator(`.square[data-at="${'ABCDEFGH'.indexOf(name[0]!) + (Number(name[1]) - 1) * 8}"]`);
const discs = async (page: Page) => [await page.locator('.disc.B').count(), await page.locator('.disc.W').count()];

async function start(page: Page, mode: 'local' | 'ai') {
  await page.goto('#/othello');
  await page.getByRole('button', { name: mode === 'ai' ? 'เล่นกับ AI' : 'เล่นสองคนในเครื่องเดียว' }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(square(page, 'D3')).toBeVisible();
}

test('two players on one device play the shortest game to its result', async ({ page }) => {
  await start(page, 'local');
  await expect(page.getByText('เดินได้ 4 ช่อง')).toBeVisible();
  await expect(page.locator('.open')).toHaveCount(4);
  await square(page, 'A1').click();
  await expect(page.getByText('ช่องนี้เดินไม่ได้')).toBeVisible();
  for (const m of ['E6', 'F4', 'E3', 'F6', 'G5', 'D6', 'E7', 'F5']) await square(page, m).click();
  expect(await discs(page)).toEqual([7, 5]);
  await page.getByRole('button', { name: 'ย้อน' }).click();
  await square(page, 'F5').click();

  // The game is saved after every move and can be continued from the home page.
  await page.getByRole('button', { name: 'กลับ' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'ออก' }).click();
  await page.goto('#/');
  await page.getByRole('button', { name: /เล่นเกมที่ค้างไว้ต่อ/ }).click();
  await square(page, 'C5').click();
  await expect(page.getByTestId('result')).toHaveText('ดำชนะ13–0');
  await expect(page.getByText(/นับหมาก.*เวลาที่เล่น 0:/)).toBeVisible();
  await page.getByRole('button', { name: 'เล่นอีกครั้ง' }).click();
  await expect(page.locator('.disc')).toHaveCount(4);
});

test('the AI answers without a network, takes back with the player, and resigning ends the game', async ({ page, context }) => {
  await page.goto('#/settings');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.locator('.offline-game', { hasText: 'โอเทลโล' }).getByRole('button', { name: 'เก็บไว้' }).click();
  await expect(page.getByText('พร้อมเล่นออฟไลน์')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await page.goto('#/othello/ai');
  await page.getByText('เต็มกำลัง').click();
  await page.getByText('เร็ว', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await square(page, 'D3').click();
  await expect(page.locator('.disc')).toHaveCount(6);
  await expect(page.getByText('ตาของคุณ')).toBeVisible();
  await page.getByRole('button', { name: 'ย้อน' }).click();
  await expect(page.locator('.disc')).toHaveCount(4);
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByRole('button', { name: 'ยอมแพ้' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'ยอมแพ้' }).click();
  await expect(page.getByTestId('result')).toContainText('คุณแพ้');
});

test('playing White, the AI moves first; its level adapts after two losses in a row', async ({ page }) => {
  await page.goto('#/othello/ai');
  await page.getByText('ปรับตามฝีมือ').click();
  await expect(page.getByText('ตอนนี้อยู่ระดับ 2')).toBeVisible();
  await page.getByText('เร็ว', { exact: true }).click();
  await page.getByText('ขาว', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  for (const again of [true, false]) {
    await expect(page.locator('.disc')).toHaveCount(5);
    await expect(page.getByText('ตาของคุณ')).toBeVisible();
    await page.getByRole('button', { name: 'เมนู' }).click();
    await page.getByRole('button', { name: 'ยอมแพ้' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'ยอมแพ้' }).click();
    if (again) await page.getByRole('button', { name: 'เล่นอีกครั้ง' }).click();
  }
  await page.getByRole('button', { name: 'เปลี่ยนการตั้งค่าเกม' }).click();
  await expect(page.getByText('ตอนนี้อยู่ระดับ 1')).toBeVisible();
});

test('a timed game charges the side to move, survives a reload and is lost when the time runs out', async ({ page }) => {
  await page.clock.install();
  await page.goto('#/othello/local');
  await page.getByText('กำหนดเอง').click();
  await page.getByRole('spinbutton').fill('1');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await page.clock.runFor(5_000);
  await square(page, 'D3').click();
  await square(page, 'C3').click(); // First turns are free; the clock starts now.
  await page.clock.runFor(20_000);
  await expect(page.getByRole('timer').first()).toHaveText('0:40');
  await expect(page.getByRole('timer').last()).toHaveText('1:00');
  await page.reload();
  await expect(page.getByRole('timer').first()).toHaveText(/0:(39|40)/);
  await page.clock.runFor(41_000);
  await expect(page.getByTestId('result')).toContainText('ขาวชนะ');
  await expect(page.getByText('อีกฝ่ายหมดเวลา')).toBeVisible();
});

test('display options apply at once and are remembered', async ({ page }) => {
  await start(page, 'local');
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByText('โมเดิร์น').click();
  await page.getByRole('switch', { name: 'แสดงช่องที่เดินได้' }).uncheck();
  await page.getByRole('button', { name: 'เสร็จ' }).click();
  await expect(page.locator('.open')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.board-scroll')).toHaveAttribute('data-look', 'modern');
  await expect(page.locator('.open')).toHaveCount(0);
});

test('the board fills the screen without scrolling on every phone size', async ({ page }) => {
  await start(page, 'local');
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
