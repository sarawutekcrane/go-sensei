import { expect, test, type Page } from '@playwright/test';
import { SIZES, drawn } from './helpers.ts';

const RULES = { stack: 1000, refill: true, min: 10, max: 10, rounds: null, dealer: 0, rotate: false, clockwise: true };
const start = async (page: Page, options: object = {}, rules: object = {}) => {
  await page.goto('');
  await page.evaluate((o) => localStorage.setItem('einsun-pokdeng-options', JSON.stringify(o)), { speed: 'fast', places: 2, ...options, rules: { ...RULES, ...rules } });
  await page.goto('#/pokdeng/ai');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.pokdeng-felt')).toBeVisible();
};
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const over = (page: Page) => page.getByTestId('hand-result');
const next = (page: Page) => page.getByRole('button', { name: /^(เริ่มมือต่อไป|เริ่มเกมใหม่)$/ });
const closed = (page: Page) => page.getByRole('button', { name: /^เปิดไพ่ใบที่/ });
/** Turns up the own cards that lie face down, if any do. */
async function flip(page: Page) {
  while (await closed(page).count() > 0) await closed(page).first().click({ timeout: 1000 }).catch(() => undefined);
}
const draw = async (page: Page) => {
  await button(page, 'จั่วไพ่').click();
  await closed(page).click();
};
/** Turns up the own cards and waits for this player's turn, dealing again after rounds that a Pok ended. */
async function turn(page: Page) {
  for (let i = 0; i < 20; i++) {
    await expect(async () => { await flip(page); expect((await over(page).isVisible()) || (await button(page, 'จั่วไพ่').isEnabled({ timeout: 100 }))).toBe(true); }).toPass({ timeout: 30_000 });
    if (!(await over(page).isVisible())) return;
    await next(page).click();
  }
}
const gains = (page: Page) => over(page).locator('b').evaluateAll((all) => all.map((e) => Number(e.textContent!.replace('−', '-').replace(/[+,]/g, ''))));

test('rounds against computer players: the dealer looks, draws, and every chip is accounted for', async ({ page }) => {
  await start(page, { places: 4 });
  await turn(page);
  await expect(page.getByTestId('value-0')).not.toBeEmpty();
  await expect(page.locator('[data-testid="value-1"]:empty, [data-testid="value-2"]:empty, [data-testid="value-3"]:empty').first()).toBeAttached();
  await button(page, 'เปิดไพ่คนอื่น').click();
  await button(page, 'เปิดทุกคน').click();
  for (const i of [1, 2, 3]) await expect(page.getByTestId(`value-${i}`)).not.toBeEmpty();
  await expect(over(page)).toHaveCount(0); // Nothing is settled yet.
  await expect(button(page, 'เปิดไพ่คนอื่น')).toBeDisabled();
  await draw(page);
  await expect(over(page).getByRole('listitem')).toHaveCount(4);
  await expect(page.locator('.own .card')).toHaveCount(3);
  expect((await gains(page)).reduce((a, b) => a + b, 0)).toBe(0);
  const heading = (await page.getByRole('heading', { level: 1 }).textContent())!;
  await page.reload();
  await expect(over(page)).toBeVisible();
  await page.waitForTimeout(1500); // No round starts by itself.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
});

test('cards are dealt face down, turned up one by one in any order, and everyone waits for the last', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, { places: 5 });
  await expect(closed(page)).toHaveCount(2);
  await expect(page.locator('.felt .card')).toHaveCount(10);
  await expect(page.locator('.felt .back')).toHaveCount(10);
  await expect(page.getByText('แตะไพ่ของคุณเพื่อเปิด')).toBeVisible();
  // The computer players finish, and then the table stands still.
  await expect(page.getByText('ครบแล้ว 4/5 คน')).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(1500);
  await expect(page.locator('.felt .back')).toHaveCount(10);
  await expect(button(page, 'จั่วไพ่')).toBeDisabled();
  await button(page, 'เปิดไพ่ใบที่ 2').click();
  await expect(page.locator('.own .card').nth(1)).toHaveAttribute('data-card', /\d/);
  await expect(page.locator('.own .card').nth(0)).toHaveClass(/back/);
  await expect(page.getByTestId('value-0')).toBeEmpty();
  // Neither turning the phone nor starting the app again changes what is open.
  const second = await page.locator('.own .card').nth(1).getAttribute('data-card');
  await page.setViewportSize({ width: 844, height: 390 });
  await drawn(page);
  await expect(closed(page)).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.own .card').nth(1)).toHaveAttribute('data-card', second!);
  await expect(closed(page)).toHaveCount(1);
  await expect(over(page)).toHaveCount(0);
  await button(page, 'เปิดไพ่ใบที่ 1').click();
  await expect(page.getByTestId('value-0')).not.toBeEmpty();
  await expect(closed(page)).toHaveCount(0);
});

test('a drawn card is turned up by hand too', async ({ page }) => {
  await start(page, {}, { dealer: 1 });
  await turn(page);
  await button(page, 'จั่วไพ่').click();
  await expect(button(page, 'เปิดไพ่ใบที่ 3')).toBeVisible();
  await expect(page.getByTestId('value-0')).toBeEmpty();
  await page.waitForTimeout(1500);
  await expect(over(page)).toHaveCount(0); // The dealer waits.
  await button(page, 'เปิดไพ่ใบที่ 3').click();
  await expect(over(page)).toBeVisible({ timeout: 10_000 });
});

test('the dealer can be changed in the middle of a round for the next one', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await start(page, { places: 4 });
  await turn(page);
  const mark = (seat: number) => page.getByTestId(`seat-${seat}`).getByRole('img', { name: 'เจ้ามือ' });
  await expect(mark(0)).toBeVisible();
  await button(page, 'เมนู').click();
  await button(page, 'เปลี่ยนเจ้ามือ').click();
  await expect(page.getByText('เจ้ามือตอนนี้: ผู้ทดสอบ')).toBeVisible();
  await button(page, 'AI 3').click();
  await expect(page.getByText('เจ้ามือมือต่อไป: AI 3')).toBeVisible();
  await expect(mark(0)).toBeVisible();
  await page.reload();
  await expect(page.getByText('เจ้ามือมือต่อไป: AI 3')).toBeVisible();
  await button(page, 'อยู่').click();
  await expect(over(page)).toContainText('เจ้ามือ');
  await button(page, 'เริ่มมือต่อไป').click();
  await expect(mark(2)).toBeVisible();
  await expect(page.getByText(/เจ้ามือมือต่อไป/)).toHaveCount(0);
});

test('a player who is not the dealer has two buttons that stay in place, and the round goes on after staying', async ({ page }) => {
  await start(page, {}, { dealer: 1 });
  await turn(page);
  await expect(button(page, 'เปิดไพ่คนอื่น')).toHaveCount(0);
  await expect(page.getByTestId('value-1')).toBeEmpty();
  await button(page, 'อยู่').click();
  await expect(over(page)).toBeVisible();
  await expect(page.locator('.own .card')).toHaveCount(2);
});

test('everyone chooses an amount before any card is dealt', async ({ page }) => {
  await start(page, { places: 3 }, { dealer: 2, max: 50 });
  await expect(page.locator('.pokdeng-felt .card')).toHaveCount(0);
  const plus = button(page, '+10');
  await expect(plus).toBeEnabled({ timeout: 15_000 });
  for (let i = 0; i < 4; i++) await plus.click();
  await expect(plus).toBeDisabled();
  await button(page, 'ลง 50 ชิป').click();
  await expect(page.locator('.own .bet')).toHaveText('50');
  await expect(page.locator('.own .card').first()).toBeVisible({ timeout: 15_000 });
});

test('a match of two rounds ends with the result of the table and starts anew by hand', async ({ page }) => {
  await start(page, {}, { rounds: 2, rotate: true });
  for (let round = 1; round <= 2; round++) {
    await expect(async () => {
      await flip(page);
      if (await button(page, 'อยู่').isEnabled({ timeout: 100 }).catch(() => false)) await button(page, 'อยู่').click();
      await expect(over(page)).toBeVisible({ timeout: 300 });
    }).toPass({ timeout: 20_000 });
    if (round === 1) await button(page, 'เริ่มมือต่อไป').click();
  }
  await expect(page.getByText('ผลรวมของโต๊ะ')).toBeVisible();
  await expect(over(page)).toContainText('ที่ 1');
  await button(page, 'เริ่มเกมใหม่').click();
  await expect(page.getByText('รอบ 1 จาก 2')).toBeAttached();
});

test('a table whose dealer could not pay everyone is refused, and a time of one’s own can be set', async ({ page }) => {
  await page.goto('#/pokdeng/ai');
  await page.getByRole('group', { name: 'จำนวนที่นั่ง' }).getByText('8', { exact: true }).click();
  await page.getByRole('group', { name: 'ชิปเริ่มต้นของทุกคน' }).getByText('500', { exact: true }).click();
  await page.getByRole('group', { name: 'จำนวนชิปต่อรอบ' }).getByText('20', { exact: true }).click();
  await expect(page.getByText(/อย่างน้อย 700 ชิป/)).toBeVisible();
  await expect(button(page, 'เริ่มเล่น')).toBeDisabled();
  await page.getByRole('group', { name: 'จำนวนชิปต่อรอบ' }).getByText('10', { exact: true }).click();
  await page.getByRole('group', { name: 'เวลาต่อการเล่นหนึ่งครั้ง' }).getByText('กำหนดเอง').click();
  await page.getByLabel(/วินาทีต่อครั้ง/).fill('25');
  await button(page, 'เริ่มเล่น').click();
  await expect(page.locator('.poker-seat')).toHaveCount(8);
});

test('eight at the table fit every phone, during a round and after it', async ({ page }) => {
  await page.goto('');
  await page.evaluate(() => localStorage.setItem('einsun-nickname', 'WWWWWWWW'));
  await page.reload();
  await start(page, { places: 8 }, { stack: 100_000 }); // Long numbers and the widest name need the most room.
  const fits = async (when: string) => {
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await drawn(page);
      const wrong = await page.evaluate(() => {
        const felt = document.querySelector('.felt')!.getBoundingClientRect();
        const out = [...document.querySelectorAll('.poker-seat, .felt .card')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.left < felt.left - 1 || r.right > felt.right + 1 || r.top < felt.top - 1 || r.bottom > felt.bottom + 1;
        }).length;
        const seats = [...document.querySelectorAll('.poker-seat')].map((e) => e.getBoundingClientRect());
        const text = document.querySelector('.own .seat-text')!.getBoundingClientRect();
        const covered = [...document.querySelectorAll('.own .card')].some((c) => c.getBoundingClientRect().left < text.right - 1);
        const overlap = covered || seats.some((a, i) => seats.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
        return { out, overlap, scroll: document.documentElement.scrollHeight - innerHeight };
      });
      expect(wrong, `${when} at ${width}x${height}`).toEqual({ out: 0, overlap: false, scroll: 0 });
    }
  };
  await expect(closed(page)).toHaveCount(2);
  await fits('turning up cards');
  await turn(page);
  await fits('playing');
  await button(page, 'จั่วไพ่').click();
  await fits('a closed third card');
  await closed(page).click();
  await expect(over(page)).toBeVisible();
  await fits('result');
});

test('turning the phone in a round keeps the table, and a button works at the first tap', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await start(page, { places: 5 });
  await turn(page);
  await page.locator('.felt').evaluate((e) => { (e as HTMLElement & { same?: boolean }).same = true; });
  for (const [width, height] of [[844, 390], [390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await drawn(page);
    await expect(page.locator('.own .card')).toHaveCount(2);
  }
  await button(page, 'จั่วไพ่').click();
  await expect(page.locator('.own .card')).toHaveCount(3);
  expect(await page.locator('.felt').evaluate((e) => (e as HTMLElement & { same?: boolean }).same)).toBe(true);
});
