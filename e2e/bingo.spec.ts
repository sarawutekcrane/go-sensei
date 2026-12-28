import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { drawn, listen, pageScroll, SIZES } from './helpers.ts';

const RULES = { cards: 1, free: true, draw: 'manual', every: 5, marking: 'auto', claim: 'manual', confirm: 5, rounds: null, targets: ['line'], random: null, combine: 'any' };
/** Starts a table on this device with these choices, up to the first look at the cards. */
const start = async (page: Page, rules: Partial<Record<keyof typeof RULES, unknown>> = {}, places = 1) => {
  await page.goto('');
  await page.evaluate((o) => localStorage.setItem('einsun-bingo-options', JSON.stringify(o)), { places, rules: { ...RULES, ...rules } });
  await page.goto('#/bingo/ai');
  await page.reload();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.locator('.bg-card').first()).toBeVisible();
};
const begin = (page: Page) => page.getByRole('button', { name: 'เริ่มออกเลข' }).click();
const draw = (page: Page) => page.getByRole('button', { name: 'ออกเลขถัดไป' });
const call = (page: Page) => page.getByRole('button', { name: 'บิงโก!', exact: true });
const cells = (page: Page) => page.locator('.bg-card .cell');

test('one person plays alone: marks by hand, a wrong call rests two seconds, and a complete line wins', async ({ page }) => {
  await start(page, { marking: 'manual' });
  // The patterns are explained with a picture before the round only, and new cards cost nothing.
  await expect(page.locator('.bg-picture')).toHaveCount(1);
  const before = await cells(page).allTextContents();
  await page.getByRole('button', { name: 'สุ่มใบที่ 1 ใหม่' }).click();
  await expect.poll(() => cells(page).allTextContents()).not.toEqual(before);
  const card = (await cells(page).allTextContents()).map(Number);
  for (const [i, n] of card.entries()) if (i !== 12) expect(Math.ceil(n / 15)).toBe((i % 5) + 1);
  await begin(page);
  await expect(page.locator('.bg-picture')).toHaveCount(0);

  // Four false marks make a line on the screen only.
  for (const i of [10, 11, 13, 14]) await cells(page).nth(i).click();
  await expect(cells(page).nth(10)).toHaveAttribute('aria-pressed', 'true');
  await call(page).click();
  await expect(page.getByText('ยังไม่ครบตามรูปแบบ')).toBeVisible();
  await expect(call(page)).toBeDisabled();
  await expect(call(page)).toBeEnabled({ timeout: 3000 });
  await page.waitForTimeout(700);
  await page.goto('');
  await page.goto('#/bingo');
  await page.getByRole('button', { name: /^โต๊ะ 1 คน/ }).click();
  await expect(cells(page).nth(10)).toHaveAttribute('aria-pressed', 'true');
  for (const i of [10, 11, 13, 14]) await cells(page).nth(i).click();

  for (let n = 1; n <= 75; n++) {
    await draw(page).click();
    await expect(page.getByRole('button', { name: `${n}/75` })).toBeVisible();
    const ball = Number(await page.locator('.bg-latest b').textContent());
    if (card.includes(ball)) await cells(page).nth(card.indexOf(ball)).click();
    if (await page.getByText('ขาด 0').isVisible()) break;
  }
  await page.getByRole('button', { name: /\/75$/ }).click();
  await expect(page.locator('.bg-history .bg-ball').first()).toBeVisible();
  await page.getByRole('button', { name: 'เสร็จ', exact: true }).click();
  await call(page).click();
  // Nobody else is there to confirm, so the round ends at once.
  await expect(page.getByTestId('hand-result')).toContainText('ผู้ทดสอบ บิงโก!');
  await expect(page.getByTestId('hand-result').locator('.win')).toHaveCount(5);
  await expect(page.getByTestId('hand-result')).toContainText('ชนะ 1 รอบ');
  await page.getByRole('button', { name: 'รอบต่อไป', exact: true }).click();
  await expect(page.getByText('รอบที่ 2')).toBeVisible();
});

test('against computer players everything can run by itself, in stages on the same cards', async ({ page }) => {
  test.setTimeout(180_000);
  await start(page, { draw: 'auto', every: 2, claim: 'auto', confirm: 3, cards: 4, targets: ['line', 'two-lines'], combine: 'stages' }, 8);
  await expect(page.getByText('1. หนึ่งแถว')).toBeVisible();
  await begin(page);
  await expect(page.getByText('ขั้น 1/2: หนึ่งแถว')).toBeVisible();
  await expect(page.getByText('ขั้น 2/2: สองแถว')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByTestId('hand-result').locator('section')).toHaveCount(2, { timeout: 80_000 });
});

test('a pause alone starts at once and stops the numbers', async ({ page }) => {
  await start(page, { draw: 'auto', every: 2 });
  await begin(page);
  await expect(page.getByRole('button', { name: '1/75' })).toBeVisible({ timeout: 5000 });
  await page.getByRole('button', { name: 'หยุดพัก' }).click();
  await expect(page.getByText('หยุดพักอยู่')).toBeVisible();
  const count = await page.getByRole('button', { name: /\/75$/ }).textContent();
  await page.waitForTimeout(3000);
  await expect(page.getByRole('button', { name: /\/75$/ })).toHaveText(count!);
  await page.getByRole('button', { name: 'เล่นต่อ' }).click();
  await expect(page.getByRole('button', { name: /\/75$/ })).not.toHaveText(count!, { timeout: 5000 });
});

test('one to four cards fit every phone, enlarge and return, and turning the phone keeps the round', async ({ page }) => {
  for (const cards of [1, 2, 3, 4]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await start(page, { cards, targets: ['line', 'two-lines', 'corners', 'x', 'plus', 'full'], combine: 'stages' });
    for (const phase of ['cards', 'draw']) {
      if (phase === 'draw') {
        await begin(page);
        await draw(page).click();
      }
      const card = await cells(page).allTextContents();
      for (const [width, height] of [...SIZES, [1280, 800]] as const) {
        await page.setViewportSize({ width, height });
        await drawn(page);
        expect(await pageScroll(page)).toEqual([0, 0, 0]);
        const felt = (await page.locator('.bingo-felt').boundingBox())!;
        for (const box of await page.locator('.bg-card, .bg-targets, .bg-calls').all()) {
          const b = (await box.boundingBox())!;
          expect(b.x >= felt.x && b.y >= felt.y && b.x + b.width <= felt.x + felt.width + 1 && b.y + b.height <= felt.y + felt.height + 1, `${cards} ${phase} ${width}x${height}`).toBe(true);
        }
        expect(await page.locator('.bg-grid').first().evaluate((el) => el.clientWidth / 5), `${cards} ${phase} ${width}x${height}`).toBeGreaterThan(16);
        for (const button of await page.locator('.controls .btn').all()) await expect(button).toBeInViewport({ ratio: 1 });
        expect(await cells(page).allTextContents()).toEqual(card);
      }
    }
    if (cards < 2) continue;
    await page.setViewportSize({ width: 320, height: 568 });
    await page.getByRole('button', { name: `ขยายใบที่ ${cards}` }).click();
    await expect(page.locator('.bg-card')).toHaveCount(1);
    await page.getByRole('button', { name: 'ดูทุกใบ' }).click();
    await expect(page.locator('.bg-card')).toHaveCount(cards);
  }
});

test('numbers are spoken once each, the newest ends the one before, turning and reloading repeat nothing, and the voice can be switched off', async ({ page }) => {
  const { raw, said } = await listen(page);
  const balls: string[] = [];
  const next = async () => {
    await draw(page).click();
    await expect(page.getByRole('button', { name: `${balls.length + 1}/75` })).toBeVisible();
    balls.push(`th ${await page.locator('.bg-latest b').textContent()}`);
    await expect.poll(async () => (await said()).at(-1)).toBe(balls.at(-1));
  };
  await start(page);
  await begin(page);
  await next();
  await next();
  await expect.poll(async () => (await raw())[0]!.ended).not.toBeNull();
  const [first, second] = await raw();
  expect(first!.ended! - second!.at).toBeLessThan(200);
  await next();
  await page.setViewportSize({ width: 844, height: 390 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  expect(await said()).toEqual(balls);

  await page.reload();
  await expect(page.getByRole('button', { name: '3/75' })).toBeVisible();
  await page.locator('.bg-targets, .bg-latest').first().click();
  await page.waitForTimeout(400);
  expect(await said()).toEqual([]);
  const voice = async () => {
    await page.getByRole('button', { name: 'เมนู' }).click();
    await page.getByRole('switch', { name: 'เสียงขานเลข' }).click();
    await page.getByRole('button', { name: 'เสร็จ', exact: true }).click();
  };
  await voice();
  await draw(page).click();
  await expect(page.getByRole('button', { name: '4/75' })).toBeVisible();
  await page.waitForTimeout(400);
  expect(await said()).toEqual([]);
  await voice();
  await draw(page).click();
  await expect.poll(async () => (await said()).length).toBe(1);
});

test('numbers that come by themselves are spoken, in the language of the app and without internet', async ({ page, context }) => {
  const { said } = await listen(page);
  await page.goto('');
  await page.evaluate(() => localStorage.setItem('go-sensei-settings', JSON.stringify({ lang: 'en' })));
  await page.goto('#/bingo/ai');
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => {
    for (const name of await caches.keys()) for (const { url } of await (await caches.open(name)).keys()) if (/bingo-en.*bin$/.test(url)) return true;
    return false;
  }), { timeout: 20_000 }).toBe(true);
  await page.evaluate((rules) => localStorage.setItem('einsun-bingo-options', JSON.stringify({ places: 2, rules })), { ...RULES, draw: 'auto', every: 3, targets: ['full'] });
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('button', { name: 'Start game' }).click();
  await page.getByRole('button', { name: 'Start drawing' }).click();
  await page.getByRole('button', { name: '3/75' }).click();
  const balls = (await page.locator('.bg-history b').allTextContents()).map((n) => `en ${n}`);
  await expect.poll(said).toEqual(balls);
});

test('the announcement can be tried out before and during a round, and says why nothing can be heard', async ({ page }) => {
  const { said } = await listen(page);
  const test = page.getByRole('button', { name: 'ทดสอบเสียงขานเลข' });
  await page.addInitScript(() => {
    const { fetch } = window;
    // Without internet, until the test says otherwise.
    window.fetch = (what, how) => (/bingo-th/.test(String(what)) && !('online' in window && window.online) ? Promise.reject(new TypeError('offline')) : fetch(what, how));
  });
  await page.goto('#/bingo/ai');
  await test.click();
  await expect(page.getByText('เล่นเสียงไม่ได้')).toBeVisible();
  await page.evaluate(() => Object.assign(window, { online: true }));
  await test.click();
  await expect(page.getByText('กำลังขาน')).toBeVisible();
  expect(await said()).toHaveLength(1);
  await start(page);
  await page.evaluate(() => Object.assign(window, { online: true }));
  await page.getByRole('button', { name: 'เมนู' }).click();
  await test.click();
  await expect.poll(async () => (await said()).length).toBe(1);

  await page.goto('#/settings');
  await page.getByRole('switch', { name: 'เสียง', exact: true }).click();
  await page.goto('#/bingo/ai');
  await expect(test).toBeDisabled();
  await expect(page.getByText('เสียงของแอปปิดอยู่')).toBeVisible();
});

test('all 75 numbers can be heard in both languages', async ({ page }) => {
  await page.goto('');
  for (const lang of ['th', 'en']) {
    const file = readFileSync(new URL(`../apps/web/src/voice/bingo-${lang}.bin`, import.meta.url)).toString('base64');
    const clips = await page.evaluate(async (text) => {
      const { buffer } = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
      const audio = new OfflineAudioContext(1, 1, 24000);
      let from = 300;
      const found = [];
      for (let i = 0; i < 75; i++) {
        const clip = await audio.decodeAudioData(buffer.slice(from, from += new DataView(buffer).getUint32(i * 4, true)));
        found.push({ long: clip.duration, first: clip.getChannelData(0).findIndex((v) => Math.abs(v) > 0.03) / clip.sampleRate, peak: Math.max(...clip.getChannelData(0).map(Math.abs)) });
      }
      return { found, whole: from === buffer.byteLength };
    }, file);
    expect(clips.whole).toBe(true);
    for (const { long, first, peak } of clips.found) {
      expect(long).toBeGreaterThan(0.4);
      expect(long).toBeLessThan(2.5);
      expect(first).toBeLessThan(0.3);
      expect(peak).toBeGreaterThan(0.2);
    }
  }
});

test('the look of the cards and the animation are chosen in the settings, and the animation can be off', async ({ page }) => {
  await page.goto('#/settings');
  await page.getByRole('group', { name: 'ลายการ์ดบิงโก' }).getByText('สีสัน').click();
  await page.getByRole('group', { name: 'ภาพเคลื่อนไหวเมื่อเลขออก (บิงโก)' }).getByText('ปิด').click();
  await start(page);
  await begin(page);
  await draw(page).click();
  await expect(page.locator('.bingo-felt')).toHaveAttribute('data-card', 'colorful');
  await expect(page.locator('.bg-ball.big')).toBeVisible();
  expect(await page.locator('.bg-ball.big').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
});
