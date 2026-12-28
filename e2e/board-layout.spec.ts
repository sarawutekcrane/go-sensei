import { expect, test, type Page } from '@playwright/test';
import { SIZES, drawn, tap } from './helpers.ts';

/** Phones, two tablets and a desktop, all wider than high. */
const WIDE = [...SIZES.filter(([w, h]) => w > h), [1024, 768], [1180, 820], [1440, 900]] as const;
const GAMES = ['go', 'othello', 'checkers', 'makruk', 'chess'] as const;

async function start(page: Page, game: (typeof GAMES)[number]) {
  await page.goto(game === 'go' ? '#/local' : `#/${game}/local`);
  if (game === 'go') await page.getByText('19×19').first().click(); // With zoom and a button for placing, it has the most controls.
  await page.getByRole('group', { name: 'เวลา' }).getByText(game === 'go' ? 'จับเวลา' : '10 นาที', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.board-scroll')).toBeVisible();
}

const measure = (page: Page) => page.evaluate(() => {
  const box = (e: Element) => e.getBoundingClientRect();
  const board = box(document.querySelector('.board-scroll')!);
  const [mine, theirs] = [box(document.querySelector('.panel.mine')!), box(document.querySelector('.panel.theirs')!)];
  const shown = [...document.querySelectorAll('.board-match button:not(.square), .board-match .player, .board-match .clock, .board-match .status')].map(box);
  return {
    width: board.width, height: board.height,
    across: Math.abs(board.left - (innerWidth - board.right)), upDown: Math.abs(board.top - (innerHeight - board.bottom)), top: board.top,
    panels: [mine.width - theirs.width, mine.right <= board.left && theirs.left >= board.right],
    hidden: shown.filter((r) => r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < 0 || r.bottom > innerHeight + 0.5).length,
    covered: shown.filter((r) => r.left < board.right - 1 && r.right > board.left + 1 && r.top < board.bottom - 1 && r.bottom > board.top + 1).length,
    scroll: [document.documentElement.scrollHeight - innerHeight, ...[...document.querySelectorAll('.panel')].map((e) => Math.max(e.scrollHeight - e.clientHeight, e.scrollWidth - e.clientWidth))],
  };
});

for (const game of GAMES) {
  test(`${game}: on its side the board is in the middle, between two panels with everything in sight`, async ({ page }) => {
    await start(page, game);
    for (const [width, height] of WIDE) {
      await page.setViewportSize({ width, height });
      await drawn(page);
      const m = await measure(page);
      const at = `${width}×${height}`;
      expect(m, at).toMatchObject({ panels: [0, true], hidden: 0, covered: 0, scroll: [0, 0, 0] });
      expect(Math.max(m.across, m.upDown, Math.abs(m.width - m.height)), at).toBeLessThanOrEqual(1);
      expect(m.top, at).toBeGreaterThanOrEqual(5);
      expect(m.height, at).toBeGreaterThanOrEqual(height - 21);
      for (const panel of ['.mine', '.theirs']) {
        await expect(page.locator(`${panel} .player`)).toHaveCount(1);
        await expect(page.getByRole('timer').and(page.locator(`${panel} .clock`))).toHaveCount(1);
      }
      await expect(page.locator('.mine .status')).toBeVisible();
      await expect(page.locator('.theirs .tools')).toBeVisible();
    }
  });

  test(`${game}: upright the board keeps the whole width between the players and the controls`, async ({ page }) => {
    await start(page, game);
    for (const [width, height] of [...SIZES.filter(([w, h]) => w < h), [768, 1024]]) {
      await page.setViewportSize({ width: width!, height: height! });
      await drawn(page);
      const m = await measure(page);
      expect(m, `${width}×${height}`).toMatchObject({ hidden: 0, covered: 0 });
      expect(m.scroll[0]).toBe(0);
      if (width! < 500) expect(m.width).toBeGreaterThanOrEqual(width! - 4);
    }
  });
}

test('the player at this device is on the left, whichever side they play', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('#/othello/ai');
  await page.getByRole('group', { name: 'เลือกฝ่าย' }).getByText('ขาว').click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.mine .player')).toContainText('ผู้ทดสอบ');
  await expect(page.locator('.theirs .player')).toContainText('AI');
  await page.setViewportSize({ width: 390, height: 844 }); // Upright, Black stays first.
  await drawn(page);
  const [black, white] = await Promise.all([0, 1].map(async (s) => (await page.getByTestId(`side-${s}`).boundingBox())!.x));
  expect(black).toBeLessThan(white!);
});

test('turning the phone while the AI thinks and the clock runs disturbs neither', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('#/othello/ai');
  await page.getByRole('group', { name: 'เลือกฝ่าย' }).getByText('ดำ').click();
  await page.getByRole('group', { name: 'เวลา' }).getByText('5 นาที', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await page.locator('.board-scroll').evaluate((e) => { (e as HTMLElement & { same?: boolean }).same = true; });
  await page.locator('.square:has(.open)').first().click(); // First turns are free; the clock runs from the next one.
  for (const [width, height] of [[844, 390], [390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await drawn(page);
  }
  await expect(page.locator('.mine .status')).toContainText('ตาของ ผู้ทดสอบ', { timeout: 15_000 });
  await expect(page.locator('.mine .clock')).toHaveText(/4:5\d/, { timeout: 5_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  const before = await page.locator('.mine .clock').textContent();
  await expect(page.locator('.mine .clock')).not.toHaveText(before!, { timeout: 3_000 });
  expect(await page.locator('.board-scroll').evaluate((e) => (e as HTMLElement & { same?: boolean }).same)).toBe(true);
});

test('scoring in Go: the count on the left, the decisions on the right, all of them in sight', async ({ page }) => {
  await page.goto('#/local');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await tap(page, 4, 4);
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'ผ่านตา' }).click();
  for (const [width, height] of WIDE) {
    await page.setViewportSize({ width, height });
    await drawn(page);
    const m = await measure(page);
    expect(m, `${width}×${height}`).toMatchObject({ hidden: 0, covered: 0 });
    expect(Math.max(m.across, m.upDown), `${width}×${height}`).toBeLessThanOrEqual(1);
    await expect(page.locator('.mine').getByTestId('score')).toBeVisible();
    await expect(page.locator('.theirs').getByRole('button', { name: 'เล่นต่อ' })).toBeVisible();
  }
});

test('the widest nickname stays inside its own label on every phone', async ({ page }) => {
  await page.goto('');
  await page.evaluate(() => localStorage.setItem('einsun-nickname', 'WWWWWWWW'));
  await page.reload();
  for (const game of ['go', 'othello', 'chess']) {
    await page.goto(game === 'go' ? '#/ai' : `#/${game}/ai`);
    await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await drawn(page);
      const out = await page.locator('.board-match .player').evaluateAll((all) => all.filter((p) => [...p.children].some((c) => c.getBoundingClientRect().right > p.getBoundingClientRect().right + 0.5)).length);
      expect(out, `${game} ${width}×${height}`).toBe(0);
    }
    await expect(page.locator('.mine .player')).toContainText('WWWWWWWW');
  }
});
