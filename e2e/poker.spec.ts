import { expect, test, type Page } from '@playwright/test';
import { SIZES, drawn } from './helpers.ts';

const NEXT = 'เริ่มมือต่อไป';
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
  const chips = await total(page);
  expect([chips >= 4000, chips % 1000]).toEqual([true, 0]); // More only if a computer player took a refill.
  const rows = page.getByTestId('hand-result').getByRole('listitem');
  await expect(rows).toHaveCount(4); // Everyone who played, with what they won or lost.
  await page.waitForTimeout(4000); // The next hand waits for the player, however long that takes.
  await expect(page.getByTestId('hand-result')).toBeVisible();
  const refill = page.getByRole('button', { name: 'เติมชิปฟรี' });
  if (await refill.isVisible()) await refill.click();
  await page.getByRole('button', { name: NEXT }).click();
  await expect(page.getByRole('heading', { name: 'มือที่ 2' })).toBeVisible();
  await expect(page.getByTestId('hand-result')).toHaveCount(0);
});

test('a raise is set with presets and the slider, within the rules', async ({ page }) => {
  await start(page, { places: 2 });
  // The AI may fold first or go all-in, so the turn that allows a raise can come later.
  const raise = page.getByRole('button', { name: /^(Raise|Bet)/ });
  const other = page.getByRole('button', { name: /^(Call|Check|เริ่มมือต่อไป|เติมชิปฟรี)/ });
  for (let i = 0; i < 30; i++) {
    await expect(raise.or(other).first()).toBeVisible({ timeout: 10_000 });
    if (await raise.isVisible()) break;
    await other.first().click({ timeout: 2000 }).catch(() => undefined);
  }
  const chips = async (what: string) => Number(((await page.locator(`.own .${what}`).textContent({ timeout: 500 }).catch(() => '0')) ?? '0').replace(/,/g, ''));
  const [stack, bet] = [await chips('stack'), await chips('bet')];
  await raise.click();
  const confirm = page.getByRole('button', { name: /^(Raise เป็น|Bet \d)/ });
  await page.getByRole('button', { name: 'All-in' }).click();
  await expect(confirm).toContainText('หมดหน้าตัก');
  await page.getByRole('button', { name: 'ต่ำสุด' }).click();
  await page.getByRole('button', { name: '+10' }).click();
  const to = Number(/[\d,]+/.exec((await confirm.textContent())!)![0].replace(/,/g, ''));
  await confirm.click();
  await expect(page.locator('.own .stack')).toHaveText((stack + bet - to).toLocaleString('en-US'));
});

test('the host changes computer players between hands, and settings that do not fit are refused', async ({ page }) => {
  await start(page, { places: 3 });
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByRole('button', { name: 'ผู้เล่นและ AI' }).click();
  await expect(page.getByLabel('ที่นั่ง 3')).toBeDisabled();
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
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await drawn(page);
    const over = await page.evaluate(() => [document.documentElement, document.querySelector('.felt')!, document.querySelector('.controls')!].map((e) => [e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth]));
    expect(over.flat().every((n) => n <= 1), `${width}x${height}: ${over}`).toBe(true);
  }
});
