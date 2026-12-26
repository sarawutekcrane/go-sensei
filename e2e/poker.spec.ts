import { expect, test, type Page } from '@playwright/test';

const PLAY = /^(Call|Check)/;
const start = async (page: Page, options: object = {}) => {
  await page.goto('');
  await page.evaluate((o) => localStorage.setItem('einsun-poker-options', JSON.stringify({ speed: 'fast', ...o })), options);
  await page.goto('#/poker/ai');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.getByTestId('pot')).toContainText('Pot');
};
/** Calls or checks until the hand is over. */
const playHand = async (page: Page) => {
  const move = page.getByRole('button', { name: PLAY });
  const over = page.getByTestId('hand-result');
  for (let i = 0; i < 20; i++) {
    await expect(move.or(over).first()).toBeVisible({ timeout: 15_000 });
    if (await over.isVisible()) return;
    await move.click({ timeout: 2000 }).catch(() => undefined);
  }
};
const total = async (page: Page) => (await page.locator('.stack').allTextContents()).reduce((n, x) => n + Number(x.replace(/,/g, '')), 0);

test('a hand against computer players ends with a winner, keeps all chips, and survives a reload', async ({ page }) => {
  await start(page);
  await expect(page.locator('[data-card]')).toHaveCount(2); // Only the player's own cards are open.
  await expect(page.locator('.card.back').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('.own [data-card]')).toHaveCount(2);
  await playHand(page);
  await expect(page.getByTestId('hand-result')).toContainText('ได้');
  expect(await total(page)).toBe(4000);
  await page.getByRole('button', { name: /แจกมือต่อไป|เติมชิปฟรี/ }).click();
  await expect(page.getByRole('heading', { name: 'มือที่ 2' })).toBeVisible({ timeout: 10_000 });
});

test('a raise is set with presets and the slider, within the rules', async ({ page }) => {
  await start(page, { places: 2 });
  const raise = page.getByRole('button', { name: /^(Raise|Bet)/ });
  await raise.click();
  await page.getByRole('button', { name: 'All-in' }).click();
  await expect(page.getByRole('button', { name: /1,000/ })).toBeVisible();
  await page.getByRole('button', { name: 'ต่ำสุด' }).click();
  await page.getByRole('button', { name: '+10' }).click();
  await page.getByRole('button', { name: /^Raise เป็น 30/ }).click();
  await expect(page.locator('.own .stack')).toHaveText('970');
});

test('the host changes computer players between hands, and settings that do not fit are refused', async ({ page }) => {
  await start(page, { places: 3 });
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByRole('button', { name: 'ผู้เล่นและ AI' }).click();
  await expect(page.getByLabel('ที่นั่ง 3')).toBeDisabled();
  await page.getByLabel('พักก่อนแจกมือต่อไป').check();
  await page.getByRole('button', { name: 'เสร็จ', exact: true }).click();
  await playHand(page);
  await page.getByRole('button', { name: 'ผู้เล่นและ AI' }).click();
  await page.getByLabel('ที่นั่ง 3').selectOption('0');
  await page.getByRole('button', { name: 'เสร็จ', exact: true }).click();
  await expect(page.getByTestId('seat-2').locator('strong')).toHaveText('ที่ว่าง');
  await page.goto('#/poker/ai');
  await page.getByRole('group', { name: 'Blinds' }).getByText('กำหนดเอง').click();
  await page.getByLabel('Big blind').fill('900');
  await expect(page.getByRole('button', { name: 'เริ่มเล่น' })).toBeDisabled();
});

test('the table fits every phone without scrolling', async ({ page }) => {
  await start(page, { places: 6 });
  for (const [width, height] of [[320, 568], [375, 667], [430, 932], [568, 320], [844, 390], [932, 430]] as const) {
    await page.setViewportSize({ width, height });
    const over = await page.evaluate(() => [document.documentElement, document.querySelector('.felt')!, document.querySelector('.controls')!].map((e) => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]));
    expect(over.flat().every((n) => n <= 0), `${width}x${height}: ${over}`).toBe(true);
  }
});
