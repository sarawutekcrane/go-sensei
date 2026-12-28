import { expect, test, type Browser, type Page } from '@playwright/test';
import { myTurn, rivalTurn } from './helpers.ts';

const SERVER = process.env.E2E_ONLINE_URL ?? 'http://localhost:8787';
const headers = { Origin: new URL(process.env.E2E_URL ?? 'http://localhost:4174').origin };
const square = (page: Page, name: string) => page.locator(`.square[data-at="${'ABCDEFGH'.indexOf(name[0]!) + (Number(name[1]) - 1) * 8}"]`);
const player = async (browser: Browser) => (await browser.newContext()).newPage();

async function startGame(browser: Browser, setup: (page: Page) => Promise<void> = async () => undefined) {
  const [black, white] = [await player(browser), await player(browser)];
  await black.goto('#/othello/new-room');
  await setup(black);
  await black.getByRole('button', { name: 'สร้างห้อง' }).click();
  const code = (await black.getByTestId('room-code').textContent())!;
  expect(await black.locator('.link').textContent()).toContain(`#/othello/online/${code}`);
  await white.goto(`#/othello/online/${code}`);
  await white.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(myTurn(black)).toBeVisible();
  await expect(rivalTurn(white)).toBeVisible();
  return { black, white, code };
}

test('friends play a whole game with a reload, a taken-back move, a pause and a rematch', async ({ browser }) => {
  const { black, white, code } = await startGame(browser);
  await square(white, 'D3').click(); // Not White's turn.
  await expect(white.locator('.disc')).toHaveCount(4);
  await square(black, 'E6').click();
  await expect(white.locator('.disc')).toHaveCount(5); // A move made before the other has arrived is ignored.
  await square(white, 'F4').click();
  await expect(black.locator('.disc')).toHaveCount(6);

  await white.getByRole('button', { name: 'ขอย้อน' }).click();
  await black.getByRole('button', { name: 'ตกลง', exact: true }).click();
  await expect(white.locator('.disc')).toHaveCount(5);
  await square(white, 'F4').click();

  await black.getByRole('button', { name: 'เมนู' }).click();
  await black.getByRole('button', { name: 'ขอหยุดเกม' }).click();
  await white.getByRole('button', { name: 'ตกลง', exact: true }).click();
  await expect(black.getByText('หยุดเกมอยู่')).toBeVisible();
  await square(black, 'E3').click();
  await expect(black.locator('.disc')).toHaveCount(6);
  await black.getByRole('button', { name: 'เล่นต่อ' }).click();
  await expect(black.getByText('หยุดเกมอยู่')).toBeHidden();

  await black.reload();
  const turns = ['E3', 'F6', 'G5', 'D6', 'E7', 'F5', 'C5'];
  for (const [i, m] of turns.entries()) {
    const [mover, watcher] = i % 2 === 0 ? [black, white] : [white, black];
    await square(mover, m).click();
    await expect(watcher.locator('.disc')).toHaveCount(7 + i);
  }
  await expect(black.getByTestId('result')).toHaveText(/^ผู้ทดสอบ( \d)? ชนะ13–0$/);
  await expect(white.getByTestId('result')).toHaveText(/^ผู้ทดสอบ( \d)? แพ้13–0$/);

  await white.getByRole('button', { name: 'ชวนเล่นอีกครั้ง' }).click();
  await black.getByRole('button', { name: 'ตกลง', exact: true }).click();
  await expect(myTurn(white)).toBeVisible(); // Sides are swapped.

  const stranger = await player(browser);
  await stranger.goto(`#/othello/online/${code}`);
  await stranger.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(stranger.getByRole('alert')).toContainText('ผู้เล่นครบแล้ว');
});

test('a player who stays away can be claimed against after the agreed wait, and time runs on the server', async ({ browser, request }) => {
  // Short limits cannot be chosen in the app, so the room is made directly.
  const token = 'T'.repeat(43);
  const made = async (settings: object) => (await (await request.post(`${SERVER}/othello/rooms`, { headers, data: { settings, first: 0, token } })).json()).code as string;
  const enter = async (page: Page, code: string, member?: string) => {
    await page.goto('#/othello/online');
    if (member) await page.evaluate(([c, t]) => localStorage.setItem('einsun-othello-rooms', JSON.stringify({ [c!]: { token: t, joined: true, at: 1 } })), [code, member]);
    await page.goto(`#/othello/online/${code}`);
    if (!member) await page.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  };
  const patient = await made({ time: null, grace: 2 });
  const [a, b] = [await player(browser), await player(browser)];
  await enter(a, patient, token);
  await enter(b, patient);
  await square(a, 'D3').click();
  await expect(b.locator('.disc')).toHaveCount(5);
  await b.close();
  await a.getByRole('button', { name: /จบเกม/ }).click();
  await expect(a.getByTestId('result')).toContainText(/ผู้ทดสอบ( \d)? ชนะ/);

  const quick = await made({ time: 3, grace: null });
  const c = await player(browser);
  await enter(a, quick, token);
  await enter(c, quick);
  await square(a, 'D3').click();
  await expect(c.locator('.disc')).toHaveCount(5);
  await square(c, 'C3').click();
  await expect(a.getByRole('timer').first()).toHaveText(/0:0[123]/);
  await expect(a.getByTestId('result')).toContainText(/ผู้ทดสอบ( \d)? แพ้/);
  await expect(c.getByText('อีกฝ่ายหมดเวลา')).toBeVisible();
});

test('the server refuses broken settings and unknown rooms', async ({ request }) => {
  const token = 'T'.repeat(43);
  const post = (path: string, data: object) => request.post(`${SERVER}/othello/${path}`, { headers, data });
  expect((await post('rooms', { settings: { time: -1, grace: null }, first: 0, token })).status()).toBe(400);
  expect((await post('rooms', { settings: { time: null, grace: null }, first: 2, token })).status()).toBe(400);
  expect((await post('rooms/ABCDE23456/join', { token })).status()).toBe(404);
});
