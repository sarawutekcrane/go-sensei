import { expect, test, type Browser, type Page } from '@playwright/test';

const SERVER = process.env.E2E_ONLINE_URL ?? 'http://localhost:8787';
const token = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
async function player(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await page.goto('./');
  await page.evaluate((n) => localStorage.setItem('einsun-nickname', n), name);
  await page.reload();
  return page;
}

test('two people with the same nickname each keep their own seat, also after coming back', async ({ browser }) => {
  const [a, b] = [await player(browser, 'แฝด'), await player(browser, 'แฝด')];
  await a.goto('#/othello/new-room');
  await a.getByRole('button', { name: 'สร้างห้อง' }).click();
  const code = (await a.getByTestId('room-code').textContent())!;
  await b.goto(`#/othello/online/${code}`);
  await b.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  // Each sees the same two names, told apart by a number, and whose turn it is.
  for (const page of [a, b]) {
    await expect(page.getByTestId('side-0')).toContainText('แฝด 1');
    await expect(page.getByTestId('side-1')).toContainText('แฝด 2');
    await expect(page.getByText('ตาของ แฝด 1')).toBeVisible();
    await expect(page.getByText('คุณ', { exact: true })).toHaveCount(0);
  }
  // A nickname chosen later is for the next room.
  await b.evaluate(() => localStorage.setItem('einsun-nickname', 'ใหม่'));
  await b.reload();
  await expect(b.locator('.mine')).toContainText('แฝด 2');
  // A third one with that name has no seat, and nobody can take one by name.
  const c = await player(browser, 'แฝด');
  await c.goto(`#/othello/online/${code}`);
  await c.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(c.getByRole('alert')).toBeVisible();
  await expect(c.locator('.squares')).toHaveCount(0);
});

test('someone who opens an invitation without a nickname gives one and goes on to the room', async ({ browser }) => {
  const a = await player(browser, 'เจ้าบ้าน');
  await a.goto('#/online-new');
  await a.getByRole('button', { name: 'สร้างห้อง' }).click();
  const code = (await a.getByTestId('room-code').textContent())!;
  const b = await (await browser.newContext({ storageState: { cookies: [], origins: [] } })).newPage();
  await b.goto(`#/online/${code}`);
  await b.getByLabel('ชื่อเล่น').fill('แขก1');
  await b.getByRole('button', { name: 'ใช้ชื่อนี้' }).click();
  await b.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(b.getByText('เจ้าบ้าน').first()).toBeVisible();
  await expect(a.getByText('แขก1').first()).toBeVisible();
});

test('the server checks nicknames itself and has no open door to members or the owner', async ({ request, baseURL }) => {
  const headers = { Origin: new URL(baseURL!).origin };
  const make = (name: unknown) => request.post(`${SERVER}/othello/rooms`, { headers, data: { settings: { time: null, grace: null }, first: 0, token: token(), name } });
  for (const name of ['', 'a b', 'Somchai12', '<b>', '😀', 5, null]) expect((await make(name)).status(), String(name)).toBe(400);
  const made = await make('ก1');
  expect(made.status()).toBe(201);
  const { code } = await made.json();
  expect((await request.post(`${SERVER}/othello/rooms/${code}/join`, { headers, data: { token: token(), name: 'a!' } })).status()).toBe(400);
  for (const path of ['me', 'friends', 'leaderboard/go', 'players/ABCDE23456', 'admin', 'admin/backup', 'me/ai']) {
    expect((await request.get(`${SERVER}/${path}`, { headers: { ...headers, Authorization: 'Bearer a.b.c' } })).status(), path).toBe(404);
  }
});
