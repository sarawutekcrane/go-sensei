import { expect, test, type Browser } from '@playwright/test';

/** A player whose browser records what the server tells it. */
const player = async (browser: Browser) => {
  const page = await (await browser.newContext()).newPage();
  const told: string[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => void told.push(String(payload))));
  return { page, told };
};

test('two people and two computer players share a table, and closed cards stay secret', async ({ browser }) => {
  test.setTimeout(90_000);
  const [host, guest] = [await player(browser), await player(browser)];
  await host.page.goto('#/pokdeng/new-room');
  await host.page.getByRole('group', { name: 'จำนวนที่นั่ง' }).getByText('4').click();
  await host.page.getByRole('combobox', { name: 'ที่นั่ง 2', exact: true }).selectOption('1');
  await host.page.getByRole('combobox', { name: 'ที่นั่ง 3', exact: true }).selectOption('5');
  await host.page.getByText('เร็ว', { exact: true }).click();
  await host.page.getByLabel('เจ้ามือคนแรก').selectOption('0');
  await host.page.getByRole('button', { name: 'เปิดโต๊ะ' }).click();
  await host.page.getByRole('button', { name: 'ชวนเพื่อน' }).click();
  const code = (await host.page.getByTestId('room-code').textContent())!;
  await host.page.getByRole('button', { name: 'เสร็จ', exact: true }).click();
  await guest.page.goto(`#/pokdeng/online/${code}`);
  await guest.page.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(guest.page.getByText('รอเจ้าของโต๊ะเริ่มเกม')).toBeVisible();
  await expect(guest.page.getByRole('button', { name: 'เริ่มเล่น' })).toHaveCount(0);
  await host.page.getByRole('button', { name: 'เริ่มเล่น' }).click();

  const flips = (page: typeof host.page) => page.getByRole('button', { name: /^เปิดไพ่ใบที่/ });
  for (let round = 1; round <= 3; round++) {
    if (round === 1) {
      // One person turns up both cards with two quick taps; the other's screen shows whom the table waits for.
      await expect(flips(guest.page)).toHaveCount(2);
      await host.page.getByRole('button', { name: 'เปิดไพ่ใบที่ 2' }).click();
      await host.page.getByRole('button', { name: 'เปิดไพ่ใบที่ 1' }).click();
      await expect(host.page.getByText('รอ ผู้ทดสอบ 4 เปิดไพ่')).toBeVisible({ timeout: 10_000 });
      await flips(guest.page).first().click();
      await expect(flips(guest.page)).toHaveCount(1);
      await guest.page.reload(); // Coming back keeps what is open.
      await expect(flips(guest.page)).toHaveCount(1);
      await expect(host.page.getByTestId('hand-result')).toHaveCount(0);
      await flips(guest.page).click();
    }
    await expect(async () => {
      for (const { page } of [guest, host]) {
        while (await flips(page).count() > 0) await flips(page).first().click({ timeout: 1000 }).catch(() => undefined);
        const stay = page.getByRole('button', { name: 'อยู่', exact: true });
        if (await stay.isEnabled({ timeout: 100 }).catch(() => false)) await stay.click({ timeout: 1000 });
      }
      for (const { page } of [host, guest]) await expect(page.getByTestId('hand-result')).toBeVisible({ timeout: 200 });
    }).toPass({ timeout: 25_000 });
    if (round === 2) {
      await guest.page.reload(); // The seat and the result are still there.
      await expect(guest.page.getByTestId('hand-result')).toBeVisible();
    }
    if (round < 3) await host.page.getByRole('button', { name: 'เริ่มมือต่อไป' }).click();
  }

  let checked = 0;
  for (const { told } of [host, guest]) {
    for (const text of told) {
      if (text === 'pong') continue;
      expect(text).not.toContain('deck');
      const { room } = JSON.parse(text);
      if (!room?.playing) continue;
      const { players, dealer, turn, result, phase } = room.hand;
      if (result) continue;
      for (const p of players) {
        if (phase === 'open') {
          // Nobody sees another's card or Pok, and nobody is sent an own card before it is turned up.
          if (p.seat !== room.you) expect([p.cards, p.value, p.did]).toEqual([null, null, null]);
          else expect(p.cards.filter((c: number | null) => c === null)).toHaveLength(p.down);
          continue;
        }
        // Before the end only a Pok is open, and what the dealer turns up in their own turn; never the dealer's cards.
        if (p.seat !== room.you && p.did !== 'pok' && (p.seat === dealer || turn !== dealer)) expect(p.cards).toBeNull();
      }
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(3);
  // Two of the same nickname are told apart by their chairs.
  await expect(host.page.getByTestId('seat-3').locator('strong')).toHaveText('ผู้ทดสอบ 4');
});

test('the server refuses a table whose dealer could not pay everyone', async ({ request, baseURL }) => {
  const server = process.env.E2E_ONLINE_URL ?? 'http://localhost:8787';
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64url');
  const options = { stack: 349, refill: true, min: 10, max: 10, rounds: null, dealer: null, rotate: true, clockwise: true };
  const data = { token, name: 'A1', settings: { time: null, grace: 60, speed: 'fast' }, options, others: Array(7).fill(null), open: false };
  expect((await request.post(`${server}/pokdeng/rooms`, { headers: { Origin: new URL(baseURL!).origin }, data })).status()).toBe(400);
});
