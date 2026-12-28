import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { tap } from './helpers.ts';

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

const answered = (page: Page) => expect(page.locator('[data-stone^="W-"]')).toHaveCount(1, { timeout: 30_000 });

test('KataGo loads by itself when the player chooses AI, says how far it is, and is loaded once', async ({ page, context }) => {
  const seen = watch(context);
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await context.route('**/engine/*.data', async (r) => { await held; await r.continue(); });
  await page.goto('#/go');
  await expect(page.getByRole('button', { name: 'เล่นกับ AI', exact: true })).toBeVisible();
  expect(seen.engine).toBe(0); // Not before it is needed.
  await startAi(page, 'เริ่มหัด');
  await expect(page.getByTestId('engine-loading')).toContainText('กำลังโหลด KataGo');
  await tap(page, 4, 4); // The player need not wait.
  await expect(page.getByText('รอ AI เตรียมตัว')).toBeVisible();
  release();
  await answered(page);
  await expect(page.getByTestId('engine-loading')).toHaveCount(0);
  await page.getByRole('button', { name: 'ย้อน' }).click();
  await expect(page.locator('[data-stone]')).toHaveCount(0);
  expect(seen).toEqual({ engine: 2, foreign: [] });

  // A new visit and another level use what is already on the device.
  await page.reload();
  await startAi(page, 'ยาก');
  await tap(page, 2, 2);
  await answered(page);
  await page.getByRole('button', { name: 'เมนู' }).click();
  await expect(page.getByText(/KataGo/).first()).toBeVisible();
  await page.getByRole('button', { name: 'ยอมแพ้' }).click();
  await page.getByRole('dialog', { name: /ยอมแพ้และจบ/ }).getByRole('button', { name: 'ยอมแพ้' }).click();
  await expect(page.getByTestId('result')).toHaveText('ขาวชนะ อีกฝ่ายยอมแพ้');
  expect(seen).toEqual({ engine: 2, foreign: [] });
});

test('a damaged or failed download is refused and can be tried again', async ({ page, context }) => {
  await context.route('**/engine/*.data', (r) => r.fulfill({ body: Buffer.alloc(11138361) }));
  await page.goto('#/ai');
  await expect(page.getByRole('alert')).toContainText('โหลด KataGo ไม่สำเร็จ', { timeout: 15_000 });
  await context.unroute('**/engine/*.data');
  await context.route('**/engine/*.data', (r) => r.abort());
  await page.getByRole('button', { name: 'ลองใหม่' }).click();
  await expect(page.getByRole('alert')).toContainText('โหลด KataGo ไม่สำเร็จ');
  await context.unroute('**/engine/*.data');
  const seen = watch(context);
  await page.getByRole('button', { name: 'ลองใหม่' }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await tap(page, 4, 4);
  await answered(page);
  expect(seen.engine).toBe(1); // The intact file is not downloaded again.
});

test('KataGo proposes dead stones and the player confirms the result', async ({ page }) => {
  await page.goto('#/go');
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

test('when KataGo cannot run, the same game continues with the light engine', async ({ page, context }) => {
  await context.route('**/engine/**', (r) => r.abort());
  await page.goto('#/go');
  await putKataGoGame(page, [{ type: 'play', color: 'B', x: 4, y: 4 }]);
  await page.goto('#/game/fixture');
  await page.getByRole('button', { name: 'เล่นต่อด้วยเอนจินเบา' }).click();
  await answered(page);
  await page.reload();
  await expect(page.locator('[data-stone]')).toHaveCount(2);
  await page.getByRole('button', { name: 'เมนู' }).click();
  await expect(page.getByText(/เอนจินเบา/)).toBeVisible(); // Never called KataGo.
});
