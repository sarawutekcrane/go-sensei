import { expect, test, type Browser, type Page } from '@playwright/test';
import { cheers, stone, tap, myTurn, rivalTurn } from './helpers.ts';

const SERVER = process.env.E2E_ONLINE_URL ?? 'http://localhost:8787';
const SITE = new URL(process.env.E2E_URL ?? 'http://localhost:4174').origin;

/** Every player gets a separate browser profile, as on two different phones. */
const player = async (browser: Browser) => (await browser.newContext({ permissions: ['clipboard-write'] })).newPage();

async function createRoom(page: Page, timed = false): Promise<string> {
  await page.goto('#/go');
  await page.getByRole('button', { name: 'เล่นกับเพื่อนออนไลน์' }).click();
  await page.getByRole('button', { name: 'สร้างห้อง' }).click();
  if (timed) await page.getByText('จับเวลา', { exact: true }).click();
  await page.getByRole('button', { name: 'สร้างห้อง' }).click();
  return (await page.getByTestId('room-code').textContent())!;
}

async function join(page: Page, code: string) {
  await page.goto(`#/online/${code}`);
  await page.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
}

async function startGame(browser: Browser, timed = false) {
  const [black, white] = [await player(browser), await player(browser)];
  const seen = { black: await cheers(black), white: await cheers(white) };
  const code = await createRoom(black, timed);
  await join(white, code);
  await expect(myTurn(black)).toBeVisible();
  await expect(rivalTurn(white)).toBeVisible();
  return { black, white, code, seen };
}

test('two players finish a game, with a reload in the middle and agreement on the score', async ({ browser }) => {
  const { black, white } = await startGame(browser);
  await tap(white, 0, 0); // Not White's turn.
  await tap(black, 4, 4);
  await expect(stone(white, 'B-E5')).toBeVisible();
  await expect(white.locator('[data-stone]')).toHaveCount(1);
  await tap(white, 0, 0);
  await expect(stone(black, 'W-A9')).toBeVisible();

  await black.reload();
  await expect(stone(black, 'W-A9')).toBeVisible();
  await black.getByRole('button', { name: 'ผ่านตา' }).click();
  await white.getByRole('button', { name: 'ผ่านตา' }).click();

  await expect(black.getByRole('heading', { name: 'นับคะแนน' })).toBeVisible();
  await tap(black, 0, 0); // Marks White's stone dead on both screens.
  await expect(white.getByTestId('score').locator('tfoot td')).toHaveText(['81', '7.5']);
  await black.getByRole('button', { name: 'ยอมรับผล' }).click();
  await expect(white.getByText('ผู้ทดสอบ 1 ยอมรับผลนี้แล้ว รอ ผู้ทดสอบ 2 ยืนยัน')).toBeVisible();
  await white.getByRole('button', { name: 'ยอมรับผล' }).click();
  for (const page of [black, white]) await expect(page.getByTestId('result')).toHaveText('ดำชนะ 73.5 แต้ม');

  await white.goto('#/history');
  await white.getByRole('button', { name: /ดำชนะ 73.5/ }).click();
  await expect(white.getByTestId('result')).toBeVisible();
});

test('taking back a move needs the friend’s consent, and resigning ends the game for both', async ({ browser }) => {
  const { black, white, seen } = await startGame(browser);
  await tap(black, 4, 4);
  await expect(stone(white, 'B-E5')).toBeVisible();
  await black.getByRole('button', { name: 'ขอย้อน' }).click();
  await white.getByRole('button', { name: 'ไม่ตกลง' }).click();
  await expect(black.getByText('ส่งคำขอแล้ว')).toBeHidden();
  await expect(stone(black, 'B-E5')).toBeVisible();
  await black.getByRole('button', { name: 'ขอย้อน' }).click();
  await white.getByRole('button', { name: 'ตกลง', exact: true }).click();
  await expect(black.locator('[data-stone]')).toHaveCount(0);

  await white.getByRole('button', { name: 'เมนู' }).click();
  await white.getByRole('button', { name: 'ยอมแพ้' }).click();
  await white.getByRole('dialog', { name: /ยอมแพ้และจบ/ }).getByRole('button', { name: 'ยอมแพ้' }).click();
  for (const page of [black, white]) await expect(page.getByTestId('result')).toHaveText('ดำชนะ อีกฝ่ายยอมแพ้');
  await expect.poll(seen.black).toEqual({ words: ['ชนะแล้ว!'], sounds: 1 });
  expect(await seen.white()).toEqual({ words: [], sounds: 0 });
});

test('a move whose reply is lost is confirmed after reconnecting and played once', async ({ browser }) => {
  const [black, white] = [await player(browser), await player(browser)];
  let cut = true;
  let commands = 0;
  await black.routeWebSocket(/\/ws$/, (ws) => {
    const server = ws.connectToServer();
    let dead = false;
    ws.onMessage((m) => {
      if (dead) return;
      server.send(m);
      if (!String(m).includes('"command"')) return;
      commands++;
      if (!cut) return;
      cut = false;
      dead = true; // The server receives the move, but the player never hears back.
      setTimeout(() => ws.close({ code: 1011 }), 300);
    });
    server.onMessage((m) => { if (!dead) ws.send(m); });
  });
  await join(white, await createRoom(black));
  await expect(myTurn(black)).toBeVisible();
  await tap(black, 4, 4);
  await expect(rivalTurn(black)).toBeVisible();
  await expect(black.locator('[data-stone]')).toHaveCount(1);
  expect(commands).toBe(2); // Sent again with the same id.
  await tap(white, 2, 2);
  await expect(stone(black, 'W-C7')).toBeVisible();
  await expect(white.locator('[data-stone]')).toHaveCount(2);
});

test('strangers cannot take a seat, watch or play', async ({ browser }) => {
  const { black, code } = await startGame(browser);
  const stranger = await player(browser);
  await join(stranger, code);
  await expect(stranger.getByRole('alert')).toContainText('ผู้เล่นครบแล้ว');

  const attempt = (first: string) => stranger.evaluate(([server, room, message]) => new Promise<{ code: number; heard: number }>((resolve) => {
    const ws = new WebSocket(`${server!.replace(/^http/, 'ws')}/rooms/${room}/ws`);
    let heard = 0;
    ws.onopen = () => ws.send(message!);
    ws.onmessage = () => heard++;
    ws.onclose = (e) => resolve({ code: e.code, heard });
  }), [SERVER, code, first]);
  expect(await attempt(JSON.stringify({ type: 'hello', token: 'A'.repeat(43) }))).toEqual({ code: 4001, heard: 0 });
  expect(await attempt(JSON.stringify({ type: 'command', id: 'abcdefgh', version: 0, command: { type: 'resign' } }))).toEqual({ code: 4001, heard: 0 });
  expect(await attempt('nonsense')).toEqual({ code: 4001, heard: 0 });
  await expect(myTurn(black)).toBeVisible();
});

test('the server refuses other websites, unknown rooms and invalid settings', async ({ request }) => {
  const url = `${SERVER}/rooms`;
  const headers = { Origin: SITE };
  const token = 'A'.repeat(43);
  const config = { size: 9, rules: 'chinese', komi: 7.5, handicap: 0 };
  expect((await request.post(url, { headers: { Origin: 'https://example.com' }, data: { config, color: 'B', token } })).status()).toBe(403);
  expect((await request.post(url, { data: { config, color: 'B', token } })).status()).toBe(403);
  expect((await request.post(url, { headers, data: { config: { ...config, size: 10 }, color: 'B', token } })).status()).toBe(400);
  expect((await request.post(`${url}/ABCDEFGHJK/join`, { headers, data: { token } })).status()).toBe(404);
  const { code } = await (await request.post(url, { headers, data: { config, color: 'B', token } })).json();
  // A repeated join with the same secret keeps the same seat.
  for (let i = 0; i < 2; i++) expect(await (await request.post(`${url}/${code}/join`, { headers, data: { token: 'B'.repeat(43) } })).json()).toEqual({ code, color: 'W' });
});

test('the player is told when the friend leaves and when they return', async ({ browser }) => {
  const { black, white, code } = await startGame(browser);
  await white.goto('#/go');
  await expect(black.getByText('อีกฝ่ายไม่ได้อยู่ในห้องตอนนี้')).toBeVisible();
  await white.goto('#/online');
  await white.getByRole('button', { name: new RegExp(code) }).click();
  await expect(black.getByText('อีกฝ่ายไม่ได้อยู่ในห้องตอนนี้')).toBeHidden();
});

test('the server keeps the time and ends the game while the player to move is away', async ({ browser }) => {
  const [black, white] = [await player(browser), await player(browser)];
  // Four seconds each: shorter than the shortest choice on the screen.
  await black.route(/\/rooms$/, (route) => {
    const body = route.request().postDataJSON();
    return route.continue({ postData: JSON.stringify({ ...body, config: { ...body.config, time: { main: 4, periods: 0, period: 0 } } }) });
  });
  await join(white, await createRoom(black));
  await expect(myTurn(black)).toBeVisible();
  await expect(black.getByTestId('clock-B')).toContainText('0:04');
  await tap(black, 4, 4);
  await expect(stone(white, 'B-E5')).toBeVisible();
  await tap(white, 2, 2);
  await expect(stone(black, 'W-C7')).toBeVisible();
  await black.goto('#/go');
  await expect(white.getByText('นาฬิกายังเดินต่อ')).toBeVisible();
  await expect(white.getByTestId('result')).toHaveText('ขาวชนะ อีกฝ่ายหมดเวลา', { timeout: 15_000 });
});

for (const [width, height] of [[320, 568], [390, 844], [844, 390]] as const) {
  test(`timed online play fits ${width}×${height}`, async ({ browser }) => {
    const { black, white } = await startGame(browser, true);
    await white.close();
    await black.setViewportSize({ width, height });
    await expect(black.getByText('อีกฝ่ายไม่ได้อยู่ในห้องตอนนี้')).toBeVisible();
    const page = await black.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight }));
    expect(page).toEqual({ x: 0, y: 0 });
    const board = (await black.getByTestId('board').boundingBox())!;
    expect(board.width).toBeGreaterThanOrEqual(width < height ? width - 1 : height - 21);
  });
}
