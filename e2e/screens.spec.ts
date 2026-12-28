import { expect, test, type Page } from '@playwright/test';
import { stone, tap } from './helpers.ts';

/** Text or controls that stick out of the screen or of the box that holds them, and controls too small to tap. */
const faults = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const width = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > width) out.push('page scrolls sideways');
  for (const e of document.querySelectorAll<HTMLElement>('button, a, p, span, strong, label, h1, h2, small, td, th, input')) {
    const b = e.getBoundingClientRect();
    if (b.width === 0 || e.closest('[hidden]') || e.matches('.choice-row input')) continue;
    const name = `${e.tagName} "${(e.textContent || e.ariaLabel || '').slice(0, 30)}"`;
    let parent = e.parentElement!;
    while (getComputedStyle(parent).display === 'contents') parent = parent.parentElement!;
    const box = parent.getBoundingClientRect();
    if (b.right > width + 1 || b.left < -1) out.push(`${name} leaves the screen`);
    else if (b.right > box.right + 1) out.push(`${name} leaves its box`);
    if (e.matches('button, a') && b.height < 43.5) out.push(`${name} is only ${Math.round(b.height)} px high`);
  }
  return out;
});

const SCREENS = ['', 'go', 'local', 'ai', 'online', 'online-new', 'othello', 'chess/ai', 'poker', 'poker/ai', 'poker/new-room', 'dummy/ai', 'settings', 'history'];
for (const [width, height] of [[320, 568], [568, 320]] as const) {
  for (const lang of ['th', 'en'] as const) {
    test(`every screen fits ${width}×${height} in ${lang}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript((l) => localStorage.setItem('go-sensei-settings', JSON.stringify({ lang: l })), lang);
      const found: Record<string, string[]> = {};
      const check = async (name: string) => {
        const f = await faults(page);
        if (f.length > 0) found[name] = f;
      };
      for (const screen of SCREENS) {
        await page.goto(`#/${screen}`);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await check(screen);
      }
      const say = (th: string, en: string) => page.getByRole('button', { name: lang === 'th' ? th : en }).first();
      await page.goto('#/local');
      await page.getByText(lang === 'th' ? 'จับเวลา' : 'Timed', { exact: true }).click();
      await check('timed setup');
      await say('เริ่มเล่น', 'Start game').click();
      await tap(page, 4, 4);
      await expect(stone(page, 'B-E5')).toBeVisible();
      await check('game');
      await say('ผ่านตา', 'Pass').click();
      await say('ผ่านตา', 'Pass').click();
      await expect(page.getByTestId('score')).toBeVisible();
      await check('scoring');
      await say('ดำยอมรับ', 'Black accepts').click();
      await say('ขาวยอมรับ', 'White accepts').click();
      await expect(page.getByTestId('result')).toBeVisible();
      await check('result');
      await say('ดูรีเพลย์', 'Replay').click();
      await expect(page.getByRole('slider')).toBeVisible();
      await check('replay');
      expect(found).toEqual({});
    });
  }
}

test('a new game starts from the settings of the last one', async ({ page }) => {
  await page.goto('#/local');
  await page.getByText('13×13', { exact: true }).click();
  await page.getByText('ญี่ปุ่น', { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(page.getByTestId('board')).toBeVisible();
  await page.goto('#/local');
  await expect(page.getByRole('radio', { name: /13×13/ })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'ญี่ปุ่น' })).toBeChecked();
  await expect(page.getByTestId('komi')).toHaveText('6.5');
});
