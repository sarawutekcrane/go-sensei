import { expect, test, type Page } from '@playwright/test';
import { drawn, pageScroll, stone, tap } from './helpers.ts';
import { at } from './moves.ts';

const PORTRAIT = { width: 390, height: 844 };
const LANDSCAPE = { width: 844, height: 390 };
const touch = async (page: Page, to: ReturnType<Page['locator']>) => {
  const b = (await to.boundingBox())!;
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
};
const start = async (page: Page, path: string) => {
  await page.goto(`#/${path}`);
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
};
/** Turns the phone and gives the page no time beyond the next picture. */
const turn = async (page: Page, size: typeof PORTRAIT) => {
  await page.setViewportSize(size);
  await drawn(page);
  expect(await pageScroll(page)).toEqual([0, 0, 0]);
};
/** Marks an element, to see later that it is still the same one. */
const mark = (page: Page, selector: string) => page.locator(selector).first().evaluate((e) => { (e as HTMLElement & { same?: boolean }).same = true; });
const kept = (page: Page, selector: string) => page.locator(selector).first().evaluate((e) => (e as HTMLElement & { same?: boolean }).same === true);

test.use({ hasTouch: true });

// The first tap after a turn must do its work, and the piece chosen before the turn must still be chosen.
const MOVES = { chess: [52, 36], makruk: [43, 35], checkers: [51, 44] } as const;
for (const [game, [from, to]] of Object.entries(MOVES)) {
  test(`${game}: a chosen piece survives a turn of the phone and moves at the first tap`, async ({ page }) => {
    await page.setViewportSize(PORTRAIT);
    await start(page, `${game}/local`);
    await mark(page, '.squares');
    await touch(page, at(page, from));
    const marks = await page.locator('.next').count();
    expect(marks).toBeGreaterThan(0);
    for (const size of [LANDSCAPE, PORTRAIT, LANDSCAPE]) await turn(page, size);
    await expect(page.locator('.next')).toHaveCount(marks);
    await touch(page, at(page, to));
    await expect(at(page, to).locator('svg, .man')).toBeVisible();
    await expect(page.locator('.next')).toHaveCount(0);
    expect(await kept(page, '.squares')).toBe(true);
  });
}

test('othello: the first tap after a turn plays', async ({ page }) => {
  await page.setViewportSize(PORTRAIT);
  await start(page, 'othello/local');
  await turn(page, LANDSCAPE);
  await touch(page, at(page, 19));
  await expect(page.locator('.disc')).toHaveCount(5);
  await turn(page, PORTRAIT);
  await touch(page, at(page, 18));
  await expect(page.locator('.disc')).toHaveCount(6);
});

test('go: the aimed stone survives a turn and is placed at the first tap', async ({ page }) => {
  await page.setViewportSize(PORTRAIT);
  await page.goto('#/local');
  await page.getByText('19×19', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await mark(page, '.board');
  await tap(page, 3, 3);
  await turn(page, LANDSCAPE);
  await expect(page.getByTestId('ghost')).toBeVisible();
  await tap(page, 3, 3);
  await expect(stone(page, 'B-D16')).toBeVisible();
  await turn(page, PORTRAIT);
  await tap(page, 15, 15);
  await tap(page, 15, 15);
  await expect(stone(page, 'W-Q4')).toBeVisible();
  expect(await kept(page, '.board')).toBe(true);
});

test('dummy: marked cards survive a turn, and buttons work at the first tap', async ({ page }) => {
  await page.setViewportSize(PORTRAIT);
  await page.goto('');
  await page.evaluate(() => localStorage.setItem('einsun-dummy-options', JSON.stringify({ speed: 'fast', places: 2 })));
  await start(page, 'dummy/ai');
  const draw = page.getByRole('button', { name: 'จั่วไพ่', exact: true });
  await expect(draw).toBeVisible({ timeout: 15_000 });
  const card = page.locator('[data-hand]').nth(2);
  await touch(page, card);
  await expect(page.locator('.hand-cards .on')).toHaveCount(1);
  await turn(page, LANDSCAPE);
  await expect(page.locator('.hand-cards .on')).toHaveCount(1);
  await touch(page, draw);
  await expect(page.locator('[data-hand]')).toHaveCount(12);
  await turn(page, PORTRAIT);
  await expect(page.locator('[data-hand]')).toHaveCount(12);
});

test('poker: the table and the computer players go on through turns, and a button works at the first tap', async ({ page }) => {
  await page.setViewportSize(PORTRAIT);
  await page.goto('');
  await page.evaluate(() => localStorage.setItem('einsun-poker-options', JSON.stringify({ speed: 'fast', places: 6 })));
  await start(page, 'poker/ai');
  const next = page.getByRole('button', { name: /^(Call|Check|เริ่มมือต่อไป|เติมชิปฟรี)/ }).first();
  for (const size of [LANDSCAPE, PORTRAIT]) {
    await expect(next).toBeVisible({ timeout: 20_000 });
    await turn(page, size);
    const before = await next.evaluate((e) => { (e as HTMLElement & { same?: boolean }).same = true; return e.textContent; });
    await touch(page, next);
    // The turn is over, so the button is gone, or it is a new one.
    await expect.poll(() => page.getByRole('button', { name: before!, exact: true }).first().evaluate((e) => (e as HTMLElement & { same?: boolean }).same === true, undefined, { timeout: 100 }).catch(() => false), { timeout: 5000 }).toBe(false);
  }
});

test('legal moves are shown or hidden at once, in every game, and the choice is remembered', async ({ page }) => {
  const hints: Record<string, string> = { othello: '.open', checkers: '.next, .can-move', makruk: '.next, .can-move', chess: '.next, .can-move' };
  for (const [game, marks] of Object.entries(hints)) {
    await start(page, `${game}/local`);
    if (game !== 'othello') await at(page, MOVES[game as keyof typeof MOVES][0]).click();
    await expect(page.locator(marks).first(), game).toBeVisible();
    const flip = async () => {
      await page.getByRole('button', { name: 'เมนู' }).click();
      await page.getByRole('switch', { name: 'แสดงตาที่เดินได้' }).click();
      await page.keyboard.press('Escape');
    };
    await flip();
    await expect(page.locator(marks), game).toHaveCount(0);
    await page.reload();
    if (game !== 'othello') await at(page, MOVES[game as keyof typeof MOVES][0]).click();
    await expect(page.locator(marks), game).toHaveCount(0);
    if (game !== 'othello') {
      await at(page, MOVES[game as keyof typeof MOVES][1]).click(); // Hiding the hints does not change what may be played.
      await expect(at(page, MOVES[game as keyof typeof MOVES][1]).locator('svg, .man')).toBeVisible();
    }
    await flip();
    if (game === 'othello') await expect(page.locator(marks).first()).toBeVisible();
  }
});

test('a check is still announced when legal moves are hidden', async ({ page }) => {
  await page.goto('');
  await page.evaluate(() => localStorage.setItem('einsun-chess-options', JSON.stringify({ legal: false })));
  await start(page, 'chess/local');
  for (const [from, to] of [[52, 36], [13, 21], [59, 31]] as const) { // e4 f6 Qh5+
    await at(page, from).click();
    await at(page, to).click();
  }
  await expect(page.locator('.in-check')).toHaveCount(1);
});

const swipe = async (page: Page, from: [number, number], to: [number, number]) => {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: [number, number]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1] }] : [] });
  await send('touchStart', from);
  for (const k of [0.25, 0.5, 0.75, 1]) await send('touchMove', [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k]);
  await send('touchEnd');
};

test('a swipe to the right on a game’s first screens returns to all games', async ({ page }) => {
  const home = page.locator('.game-grid');
  for (const screen of ['go', 'ai', 'othello', 'checkers/ai', 'makruk', 'chess/local', 'poker', 'dummy/ai', 'pokdeng/ai', 'bingo/ai']) {
    await page.goto(`#/${screen}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await swipe(page, [80, 60], [260, 70]);
    await expect(home, screen).toBeVisible();
  }
  await page.goto('#/othello/ai');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const [from, to] of [[[5, 60], [260, 70]], [[260, 60], [80, 60]], [[80, 60], [120, 60]], [[80, 60], [200, 400]]] as [[number, number], [number, number]][]) {
    await swipe(page, from, to); // From the very edge, to the left, too short, or mostly downwards.
  }
  await page.waitForTimeout(100);
  await expect(home).toHaveCount(0);
  await page.goto('#/othello/local');
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.disc')).toHaveCount(4);
  await swipe(page, [80, 60], [300, 60]);
  await swipe(page, [80, 780], [300, 780]);
  await page.waitForTimeout(100);
  await expect(home).toHaveCount(0); // Never during a match.
});

test('settings of the whole app come from every game’s old choices, hold everywhere and are not repeated in a game', async ({ page }) => {
  await page.goto('licenses.txt');
  await page.evaluate(() => {
    localStorage.setItem('go-sensei-settings', JSON.stringify({ lang: 'th', theme: 'dark', coords: true, coach: true }));
    localStorage.setItem('einsun-chess-options', JSON.stringify({ look: 'modern', sound: false, legal: false }));
    localStorage.setItem('einsun-poker-options', JSON.stringify({ look: 'blue' }));
  });
  await page.goto('#/settings');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(html).toHaveAttribute('data-look', 'modern');
  await expect(html).toHaveAttribute('data-table', 'blue');
  await expect(page.getByRole('switch', { name: 'เสียง' })).not.toBeChecked();
  await page.getByText('English', { exact: true }).click();
  await page.goto('#/chess/ai');
  await expect(page.getByRole('switch', { name: 'Show legal moves' })).not.toBeChecked();
  await page.goto('#/othello/local');
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Menu' }).click();
  for (const name of ['Sound', 'Animation', 'Vibration']) await expect(page.getByRole('switch', { name })).toHaveCount(0);
  await page.reload();
  await expect(html).toHaveAttribute('lang', 'en');
});

test('cards are large, and the table is wider when the phone lies on its side', async ({ page }) => {
  await page.goto('');
  await page.evaluate(() => {
    localStorage.setItem('einsun-poker-options', JSON.stringify({ speed: 'slow', places: 6 }));
    localStorage.setItem('einsun-dummy-options', JSON.stringify({ speed: 'slow', places: 4 }));
  });
  // A fifth wider than on the version before, which had cards of 59 px for poker and 53 px for Dummy on these screens.
  for (const [game, own, least] of [['poker', '.own .card', 70], ['dummy', '[data-hand]', 63]] as const) {
    await start(page, `${game}/ai`);
    await expect(page.locator('.felt')).toBeVisible();
    for (const [size, share] of [[PORTRAIT, 0.98], [LANDSCAPE, 0.7]] as const) {
      await turn(page, size);
      const felt = (await page.locator('.felt').boundingBox())!;
      await expect.poll(async () => (await page.locator(own).first().boundingBox())!.width, `${game} ${size.width}`).toBeGreaterThanOrEqual(least); // Cards turn over first.
      expect(felt.width / size.width, `${game} ${size.width}`).toBeGreaterThanOrEqual(share);
    }
  }
});
