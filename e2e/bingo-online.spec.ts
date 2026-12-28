import { expect, test, type Browser, type Page } from '@playwright/test';
import { listen } from './helpers.ts';

/** A player whose browser records what the server tells it. */
const player = async (browser: Browser) => {
  const page = await (await browser.newContext()).newPage();
  const told: string[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => void told.push(String(payload))));
  return { page, told, voice: await listen(page) };
};
const choose = (page: Page, group: string, text: string) => page.getByRole('group', { name: group, exact: true }).getByText(text, { exact: true }).click();
/** Opens a room and lets the others in. */
const table = async (host: Page, guests: Page[], set: () => Promise<void>) => {
  await host.goto('#/bingo/new-room');
  await expect(host.getByRole('group', { name: 'จำนวนที่นั่ง' }).getByText('คนเดียว')).toHaveCount(0);
  await choose(host, 'จำนวนที่นั่ง', String(guests.length + 1));
  await set();
  await host.getByRole('button', { name: 'เปิดโต๊ะ' }).click();
  await host.getByRole('button', { name: 'ชวนเพื่อน' }).click();
  const code = (await host.getByTestId('room-code').textContent())!;
  await host.getByRole('button', { name: 'เสร็จ', exact: true }).click();
  for (const guest of guests) {
    await guest.goto(`#/bingo/online/${code}`);
    await guest.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
    await expect(guest.getByText('รอเจ้าของโต๊ะเริ่มเกม')).toBeVisible();
  }
  await host.getByRole('button', { name: 'เปิดการ์ด' }).click();
  return code;
};
const drawNext = (page: Page) => page.getByRole('button', { name: 'ออกเลขถัดไป' });
const call = (page: Page) => page.getByRole('button', { name: 'บิงโก!', exact: true });
const count = (page: Page, n: number) => expect(page.getByRole('button', { name: `${n}/75` })).toBeVisible();

test('two people: the host hands over the drawing, both agree to a pause, marks survive a reload, and both can win', async ({ browser }) => {
  test.setTimeout(150_000);
  const [host, guest] = [await player(browser), await player(browser)];
  const all = [host.page, guest.page];
  await table(host.page, [guest.page], async () => {
    await choose(host.page, 'การ์ดของแต่ละคน', '2');
    await choose(host.page, 'การออกเลข', 'กดเอง');
    await host.page.getByLabel(/^เวลาให้คนอื่นยืนยัน/).fill('10');
  });
  await expect(guest.page.getByText('รอ ผู้ทดสอบ 1 เริ่มออกเลข')).toBeVisible();
  await expect(guest.page.getByRole('button', { name: 'เริ่มออกเลข' })).toHaveCount(0);
  await host.page.getByRole('button', { name: 'เริ่มออกเลข' }).click();

  // Only the caller draws; the host can hand that over in the middle of a round.
  await expect(drawNext(guest.page)).toHaveCount(0);
  await drawNext(host.page).click();
  for (const page of all) await count(page, 1);
  await host.page.getByRole('button', { name: 'เมนู' }).click();
  await host.page.getByRole('button', { name: 'ให้ใครออกเลข' }).click();
  await host.page.getByRole('button', { name: 'ผู้ทดสอบ 2', exact: true }).click();
  await expect(drawNext(host.page)).toHaveCount(0);
  await drawNext(guest.page).click();
  for (const page of all) await count(page, 2);
  // Everyone hears each number once, whoever draws it.
  const heard = async (page: Page) => {
    await page.getByRole('button', { name: '2/75' }).click();
    const balls = (await page.locator('.bg-history b').allTextContents()).map((n) => `th ${n}`);
    await page.getByRole('button', { name: 'เสร็จ', exact: true }).click();
    return balls;
  };
  for (const { page, voice } of [host, guest]) await expect.poll(voice.said).toEqual(await heard(page));

  // A pause needs everyone. Refusing ends the question.
  await host.page.getByRole('button', { name: 'หยุดพัก' }).click();
  await expect(host.page.getByText('รอทุกคนตกลง')).toBeVisible();
  await guest.page.getByRole('button', { name: 'ไม่ตกลง' }).click();
  await expect(host.page.getByText('รอทุกคนตกลง')).toHaveCount(0);
  await host.page.getByRole('button', { name: 'หยุดพัก' }).click();
  await guest.page.locator('.bg-asked .primary').click();
  for (const page of all) await expect(page.getByText('หยุดพักอยู่')).toBeVisible();
  await expect(drawNext(guest.page)).toHaveCount(0);
  await guest.page.getByRole('button', { name: 'เล่นต่อ' }).click();
  await expect(host.page.getByText('หยุดพักอยู่')).toHaveCount(0);

  // A mark is the player's own business and comes back after a reload.
  const cell = (page: Page) => page.locator('.bg-card .cell').first();
  await cell(guest.page).click();
  await guest.page.waitForTimeout(1200);
  await guest.page.reload();
  await expect(cell(guest.page)).toHaveAttribute('aria-pressed', 'true');
  await count(guest.page, 2);
  expect(await guest.voice.said()).toEqual([]);
  await expect(cell(host.page)).toHaveAttribute('aria-pressed', 'false');
  await cell(guest.page).click();

  // Numbers go on until both have a line; neither has called.
  const numbers = await Promise.all(all.map((page) => page.locator('.bg-card .cell').allTextContents()));
  for (let n = 3; n <= 75; n++) {
    await drawNext(guest.page).click();
    for (const page of all) await count(page, n);
    if (n < 45 && n % 15) continue;
    await guest.page.getByRole('button', { name: `${n}/75` }).click();
    const out = (await guest.page.locator('.bg-history b').allTextContents());
    await guest.page.getByRole('button', { name: 'เสร็จ', exact: true }).click();
    for (const [i, page] of all.entries()) {
      for (const [k, text] of numbers[i]!.entries()) {
        const c = page.locator('.bg-card .cell').nth(k);
        if (out.includes(text) && (await c.getAttribute('aria-pressed')) === 'false') await c.click();
      }
    }
    if ((await Promise.all(all.map((page) => page.getByText('ขาด 0').count()))).every((x) => x > 0)) break;
  }
  await call(guest.page).click();
  await expect(host.page.getByText('ผู้ทดสอบ 2 บิงโก!')).toBeVisible();
  await expect(drawNext(guest.page)).toBeDisabled();
  await call(host.page).click();
  for (const page of all) await expect(page.getByTestId('hand-result').locator('.bg-wins .bg-card')).toHaveCount(2);
  for (const page of all) await expect(page.getByTestId('hand-result').locator('li.winner')).toHaveCount(2);

  let checked = 0;
  for (const { told } of [host, guest]) {
    for (const text of told) {
      if (text === 'pong') continue;
      expect(text).not.toContain('balls":[');
      const { room } = JSON.parse(text);
      if (!room?.playing) continue;
      // Neither another's cards nor a number that is not out, and no count of who is close.
      expect(Object.keys(room.hand).sort()).toEqual(['asked', 'cards', 'closes', 'drawn', 'marks', 'options', 'over', 'paused', 'phase', 'players', 'results', 'round', 'stage', 'targets', 'won', 'wrong', 'you']);
      for (const p of room.hand.players) expect(p.cards).toBeNull();
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(20);
});

test('an open table runs by itself for three, has no pause, and someone who comes later plays from the next round', async ({ browser }) => {
  test.setTimeout(150_000);
  const [host, guest, late] = [await player(browser), await player(browser), await player(browser)];
  await host.page.goto('#/bingo/new-room');
  await choose(host.page, 'จำนวนที่นั่ง', '3');
  await choose(host.page, 'การ์ดของแต่ละคน', '4');
  await host.page.getByLabel('ให้ใครก็ได้เข้าร่วม').check();
  await choose(host.page, 'ออกเลขทุก', 'กำหนดเอง');
  await host.page.getByLabel(/^วินาทีระหว่างเลข/).fill('2');
  await choose(host.page, 'ทำเครื่องหมายบนการ์ด', 'อัตโนมัติ');
  await choose(host.page, 'การประกาศบิงโก', 'อัตโนมัติ');
  await host.page.getByRole('button', { name: 'เปิดโต๊ะ' }).click();
  await expect(host.page.getByRole('button', { name: 'ชวนเพื่อน' })).toBeVisible();
  for (const { page } of [guest, late]) {
    if (page === late.page) {
      await host.page.getByRole('button', { name: 'เปิดการ์ด' }).click();
      await host.page.getByRole('button', { name: 'เริ่มออกเลข' }).click();
      await expect(host.page.locator('.bingo-felt .bg-card')).toHaveCount(4);
    }
    // The server lists a new table a moment after it is made.
    await expect(async () => {
      await page.goto('');
      await page.goto('#/bingo/online');
      await page.locator('.games .game-link').first().click({ timeout: 2000 });
    }).toPass();
    await page.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
    if (page === guest.page) await expect(page.getByText('รอเจ้าของโต๊ะเริ่มเกม')).toBeVisible();
  }
  await expect(late.page.getByText('รอเล่นรอบต่อไป').first()).toBeVisible();
  await expect(late.page.locator('.bg-card')).toHaveCount(0);
  for (const { page } of [host, guest]) await expect(page.getByRole('button', { name: 'หยุดพัก' })).toHaveCount(0);
  await expect(host.page.getByTestId('hand-result')).toBeVisible({ timeout: 130_000 });
  await host.page.getByRole('button', { name: 'รอบต่อไป', exact: true }).click();
  await expect(late.page.locator('.bg-card')).toHaveCount(4);
});

test('the server refuses a room for one, and settings that are not offered', async ({ request, baseURL }) => {
  const server = process.env.E2E_ONLINE_URL ?? 'http://localhost:8787';
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const options = { cards: 1, free: true, draw: 'auto', every: 5, marking: 'auto', claim: 'auto', confirm: 5, rounds: null, targets: ['line'], random: null, combine: 'any' };
  const data = { token, name: 'A1', settings: { time: null, grace: 60, speed: 'fast' }, options, others: [null], open: false };
  const post = async (change: object) => (await request.post(`${server}/bingo/rooms`, { headers: { Origin: new URL(baseURL!).origin }, data: { ...data, ...change } })).status();
  expect(await post({ others: [] })).toBe(400);
  expect(await post({ others: Array(8).fill(null) })).toBe(400);
  expect(await post({ options: { ...options, cards: 5 } })).toBe(400);
  expect(await post({ options: { ...options, targets: ['blackout'] } })).toBe(400);
});

test('an invitation names the game and carries the link of the room, for tables and for board games', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => {
    const shared: unknown[] = [];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (data: unknown) => void shared.push(data) });
  });
  const shared = () => page.evaluate(() => (window as unknown as { shared: unknown[] }).shared.at(-1));
  await page.goto('#/bingo/new-room');
  await page.getByRole('button', { name: 'เปิดโต๊ะ' }).click();
  await page.getByRole('button', { name: 'ชวนเพื่อน' }).click();
  await page.getByRole('button', { name: 'ส่งลิงก์ให้เพื่อน' }).click();
  const code = await page.getByTestId('room-code').textContent();
  expect(await shared()).toEqual({ title: 'EinsUn Game Center', text: 'มาเล่นบิงโกด้วยกันที่ EinsUn Game Center', url: expect.stringMatching(new RegExp(`/go-sensei/#/bingo/online/${code}$`)) });

  await page.goto('#/othello/new-room');
  await page.getByRole('button', { name: 'สร้างห้อง' }).click();
  await page.getByRole('button', { name: 'ส่งลิงก์ให้เพื่อน' }).click();
  expect(await shared()).toMatchObject({ text: 'มาเล่นโอเทลโลด้วยกันที่ EinsUn Game Center' });
});

test('where nothing can share, the invitation is copied with its link, and the link alone as before', async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.addInitScript(() => {
    delete (Navigator.prototype as { share?: unknown }).share;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void Object.assign(window, { text }) } });
  });
  const text = () => page.evaluate(() => (window as unknown as { text: string }).text);
  await page.goto('#/bingo/new-room');
  await page.getByRole('button', { name: 'เปิดโต๊ะ' }).click();
  await page.getByRole('button', { name: 'ชวนเพื่อน' }).click();
  await page.getByRole('button', { name: 'คัดลอกคำเชิญพร้อมลิงก์' }).click();
  expect(await text()).toMatch(/^มาเล่นบิงโกด้วยกันที่ EinsUn Game Center\nhttps?:.*\/go-sensei\/#\/bingo\/online\/\w{10}$/);
  await page.getByRole('button', { name: 'คัดลอกลิงก์', exact: true }).click();
  expect(await text()).toMatch(/^https?:\S+$/);
});
