import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { stone, tap } from './helpers.ts';

const status = (page: Page) => page.getByTestId('engine-status');
const READY = 'พร้อมใช้แบบออฟไลน์';

/** Counts engine downloads, including any made from workers or the service worker. */
function watch(context: BrowserContext) {
  const seen = { engine: 0, foreign: [] as string[] };
  context.on('request', (r) => {
    const url = new URL(r.url());
    if (!url.protocol.startsWith('http')) return;
    if (url.pathname.includes('/engine/') && !r.serviceWorker()) seen.engine++;
    if (!url.pathname.startsWith('/go-sensei/')) seen.foreign.push(r.url());
  });
  return seen;
}

async function installKataGo(page: Page) {
  await page.goto('#/offline-ai');
  await page.getByRole('button', { name: /^ติดตั้ง/ }).click();
  await expect(status(page)).toHaveText(READY, { timeout: 30_000 });
}

/** Stores a KataGo game directly, with the player as Black. */
async function putKataGoGame(page: Page, actions: object[]) {
  await page.evaluate(async (list) => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open('go-sensei', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('games', { keyPath: 'id' });
      r.onsuccess = () => resolve(r.result);
    });
    const tx = db.transaction('games', 'readwrite');
    tx.objectStore('games').put({
      v: 1, id: 'fixture', mode: 'ai', ai: { human: 'B', engine: 'katago', level: 1 }, createdAt: 1, updatedAt: 1,
      config: { size: 9, rules: 'chinese', komi: 7.5, handicap: 0 }, actions: list, result: null,
    });
    await new Promise((resolve) => { tx.oncomplete = resolve; });
    db.close();
  }, actions);
}

async function startAi(page: Page, level: string) {
  await page.goto('#/go');
  await page.getByRole('button', { name: 'เล่นกับ AI', exact: true }).click();
  await page.getByText(level, { exact: true }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
}

test('the light engine plays without any download', async ({ page, context }) => {
  const seen = watch(context);
  await startAi(page, 'เริ่มหัด');
  await tap(page, 4, 4);
  await expect(page.locator('[data-stone^="W-"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'ย้อน' }).click();
  await expect(page.locator('[data-stone]')).toHaveCount(0);
  expect(seen).toEqual({ engine: 0, foreign: [] });
});

test('KataGo installs once, then plays from a cold offline start', async ({ page, context }) => {
  const seen = watch(context);
  await installKataGo(page);
  expect(seen.engine).toBe(2);
  await page.close();
  await context.setOffline(true);

  const cold = await context.newPage();
  await startAi(cold, 'ยาก');
  await tap(cold, 4, 4);
  await expect(cold.locator('[data-stone^="W-"]')).toHaveCount(1, { timeout: 20_000 });
  await cold.reload();
  await expect(stone(cold, 'B-E5')).toBeVisible();
  await expect(cold.locator('[data-stone]')).toHaveCount(2);

  // A different level uses the same installed model.
  await startAi(cold, 'เริ่มหัด');
  await tap(cold, 2, 2);
  await expect(cold.locator('[data-stone^="W-"]')).toHaveCount(1, { timeout: 20_000 });
  await cold.getByRole('button', { name: 'เมนู' }).click();
  await cold.getByRole('button', { name: 'ยอมแพ้' }).click();
  await cold.getByRole('dialog', { name: /ยอมแพ้และจบ/ }).getByRole('button', { name: 'ยอมแพ้' }).click();
  await expect(cold.getByTestId('result')).toHaveText('ขาวชนะ อีกฝ่ายยอมแพ้');
  expect(seen).toEqual({ engine: 2, foreign: [] });
});

test('an interrupted or damaged download is refused, then repaired without losing games', async ({ page, context }) => {
  await context.route('**/engine/*.data', (r) => r.fulfill({ body: Buffer.alloc(11138361) }));
  await page.goto('#/offline-ai');
  await page.getByRole('button', { name: /^ติดตั้ง/ }).click();
  await expect(page.getByRole('alert')).toContainText('ไฟล์ไม่ตรงกับต้นฉบับ');
  await expect(status(page)).toHaveText('ไฟล์บางส่วนหายหรือเสียหาย');
  await context.unroute('**/engine/*.data');
  await context.route('**/engine/*.data', (r) => r.abort());
  await page.getByRole('button', { name: 'ซ่อมไฟล์' }).click();
  await expect(page.getByRole('alert')).toContainText('ทำไม่สำเร็จ');
  await context.unroute('**/engine/*.data');
  const seen = watch(context);
  await page.getByRole('button', { name: 'ซ่อมไฟล์' }).click();
  await expect(status(page)).toHaveText(READY, { timeout: 30_000 });
  expect(seen.engine).toBe(1); // The intact file is not downloaded again.
});

test('KataGo proposes dead stones and the player confirms the result', async ({ page }) => {
  await installKataGo(page);
  // A settled position: Black owns the left, White the right, with one hopeless White stone on the left.
  const wall = Array.from({ length: 9 }, (_, y) => [{ type: 'play', color: 'B', x: 3, y }, { type: 'play', color: 'W', x: 4, y }]).flat();
  const actions = [...wall, { type: 'pass', color: 'B' }, { type: 'play', color: 'W', x: 0, y: 0 }, { type: 'pass', color: 'B' }, { type: 'pass', color: 'W' }];
  await putKataGoGame(page, actions);
  await page.goto('#/game/fixture');
  await expect(page.getByText(/เครื่องหมายหมากตายเป็นข้อเสนอจาก AI/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('score').locator('tfoot td')).toHaveText(['36', '52.5']);
  await page.getByRole('button', { name: 'ยอมรับผล' }).click();
  await expect(page.getByTestId('result')).toHaveText('ขาวชนะ 16.5 แต้ม');
});

test('when KataGo cannot run, the same game continues with the light engine', async ({ page }) => {
  await page.goto('#/go');
  await putKataGoGame(page, [{ type: 'play', color: 'B', x: 4, y: 4 }]); // KataGo is not installed here.
  await page.goto('#/game/fixture');
  await page.getByRole('button', { name: 'เล่นต่อด้วยเอนจินเบา' }).click();
  await expect(page.locator('[data-stone^="W-"]')).toHaveCount(1, { timeout: 15_000 });
  await page.reload();
  await expect(page.locator('[data-stone]')).toHaveCount(2);
  await page.getByRole('button', { name: 'เมนู' }).click();
  await expect(page.getByText(/เอนจินเบา/)).toBeVisible();
});

test('a device that reports little memory starts with the light device effort', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 }));
  await page.goto('#/offline-ai');
  await expect(page.locator('label.selected')).toContainText('3 วิ');
});

const coach = (page: Page, mode: string) => page.getByRole('group', { name: 'โค้ช AI' }).getByText(mode, { exact: true }).click();

test('the coach hints, explains and reviews a game with the network off', async ({ page, context }) => {
  const seen = watch(context);
  await installKataGo(page);
  await context.setOffline(true);
  // Black's three stones are in atari; only E2 saves them.
  const moves = [[4, 4], [3, 4], [4, 5], [3, 5], [4, 6], [3, 6], [2, 2], [5, 4], [6, 2], [5, 5], [2, 6], [5, 6], [6, 6], [4, 3]];
  await putKataGoGame(page, moves.map(([x, y], i) => ({ type: 'play', color: i % 2 ? 'W' : 'B', x, y })));
  await page.goto('#/game/fixture');
  await page.getByRole('button', { name: 'คำใบ้' }).click();
  const panel = page.getByTestId('coach');
  await expect(panel).toContainText('ลองดูด้านล่าง', { timeout: 20_000 });
  await expect(panel).toContainText('กลุ่มของคุณที่ถูกอาตาริ');
  await expect(page.getByTestId('label')).toHaveCount(0); // A hint does not give the move away.
  await page.getByRole('button', { name: 'แสดงตาที่แนะนำ' }).click();
  await expect(page.locator('[data-point="E2"]')).toHaveText('A');
  await expect(panel).toContainText('ช่วยหมาก 3 เม็ดที่ถูกอาตาริ');

  await tap(page, 0, 0); // Ignores the advice; it disappears with the position it was about.
  await expect(panel).toBeHidden();
  await expect(page.locator('[data-stone^="W-"]')).toHaveCount(8, { timeout: 20_000 });

  await page.goto('#/game/fixture/replay');
  await page.getByRole('button', { name: 'ให้โค้ชทบทวนเกมนี้' }).click();
  await page.getByRole('button', { name: /ตาที่ 15 ดำ A9/ }).click({ timeout: 40_000 });
  await expect(page.getByTestId('mistake')).toContainText('คู่แข่งจับกินได้ทันที 3 เม็ด');
  await expect(page.locator('[data-point="E2"]')).toHaveText('A');
  await expect(page.locator('[data-point="A9"]')).toHaveText('×');
  await page.reload();
  await expect(page.getByTestId('lead-chart')).toBeVisible(); // Saved with the game.
  expect(seen).toEqual({ engine: 2, foreign: [] });
});

test('switching the coach off removes it, and without KataGo it says what is missing', async ({ page }) => {
  await startAi(page, 'เริ่มหัด');
  await page.getByRole('button', { name: 'คำใบ้' }).click();
  await expect(page.getByTestId('coach')).toContainText('ต้องติดตั้ง KataGo');
  await page.setViewportSize({ width: 320, height: 568 });
  expect((await page.getByTestId('board').boundingBox())!.width).toBeGreaterThanOrEqual(319); // Advice never shrinks the board.
  await page.getByRole('button', { name: 'เมนู' }).click();
  await coach(page, 'ปิด');
  await page.getByRole('button', { name: 'เสร็จ', exact: true }).click();
  await expect(page.getByRole('button', { name: 'คำใบ้' })).toHaveCount(0);
  await expect(page.getByTestId('coach')).toHaveCount(0);
  await tap(page, 4, 4);
  await expect(page.locator('[data-stone^="W-"]')).toHaveCount(1);
});
