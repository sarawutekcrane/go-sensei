import { expect, test, type Browser } from '@playwright/test';

/** A player whose browser records what the server tells it. */
const player = async (browser: Browser) => {
  const page = await (await browser.newContext()).newPage();
  const told: string[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => void told.push(String(payload))));
  return { page, told };
};

test('three people and a computer player share a table, closed cards stay secret, and a seat is freed', async ({ browser }) => {
  test.setTimeout(90_000);
  const [host, two, three] = [await player(browser), await player(browser), await player(browser)];
  const all = [host, two, three];
  await host.page.goto('#/poker/new-room');
  await host.page.getByRole('group', { name: 'จำนวนที่นั่ง' }).getByText('4').click();
  await host.page.getByLabel('ที่นั่ง 2').selectOption('1');
  await host.page.getByText('เร็ว', { exact: true }).click();
  await host.page.getByLabel('ให้ใครก็ได้เข้าร่วม').check();
  await host.page.getByRole('button', { name: 'เปิดโต๊ะ' }).click();
  await host.page.getByRole('button', { name: 'ชวนเพื่อน' }).click();
  const code = (await host.page.getByTestId('room-code').textContent())!;
  await host.page.getByRole('button', { name: 'เสร็จ', exact: true }).click();

  // One uses the link, the other the list of open tables.
  await two.page.goto(`#/poker/online/${code}`);
  await two.page.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(two.page.getByText('รอเจ้าของโต๊ะเริ่มเกม')).toBeVisible();
  await three.page.goto('#/poker/online');
  await three.page.locator('.games .game-link').first().click();
  await three.page.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(three.page).toHaveURL(new RegExp(code));
  await expect(host.page.getByTestId('seat-3').locator('strong')).toHaveText('ผู้ทดสอบ 4');
  await host.page.getByRole('button', { name: 'เริ่มเล่น' }).click();

  const over = host.page.getByTestId('hand-result');
  for (let i = 0; i < 60 && !(await over.isVisible()); i++) {
    for (const { page } of all) {
      const move = page.getByRole('button', { name: /^(Call|Check)/ });
      if (await move.isVisible()) await move.click({ timeout: 1000 }).catch(() => undefined);
    }
    await host.page.waitForTimeout(100);
  }
  await expect(over).toBeVisible();
  for (const { page } of all) await expect(page.getByTestId('hand-result')).toBeVisible();

  let checked = 0;
  for (const { told } of all) {
    for (const text of told) {
      if (text === 'pong') continue;
      expect(text).not.toContain('deck');
      const { room } = JSON.parse(text);
      // All-in hands are turned up before the end. That cannot happen here, because nobody raises above a call.
      if (!room?.playing) continue;
      const open = room.hand.players.filter((p: { cards: unknown; seat: number }) => p.cards && p.seat !== room.you);
      expect(open).toEqual([]);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(5);

  await three.page.getByRole('button', { name: 'เมนู' }).click();
  await three.page.getByRole('button', { name: 'ลุกจากโต๊ะ' }).click();
  await three.page.getByRole('dialog', { name: /คืนที่นั่ง/ }).getByRole('button', { name: 'ลุกจากโต๊ะ' }).click();
  await expect(three.page).toHaveURL(/#\/poker$/);
  await expect(host.page.getByTestId('seat-3').locator('strong')).toHaveText('ที่ว่าง', { timeout: 30_000 });
  await two.page.reload();
  await expect(two.page.locator('.own')).toBeVisible(); // The seat is still there after a reload.
  await host.page.waitForTimeout(2000); // No hand starts by itself; the host decides.
  await expect(host.page.getByTestId('hand-result')).toBeVisible();
  await expect(two.page.getByRole('button', { name: 'เริ่มมือต่อไป' })).toHaveCount(0);
  await host.page.getByRole('button', { name: 'เริ่มมือต่อไป' }).click();
  for (const { page } of [host, two]) await expect(page.getByRole('heading', { name: 'มือที่ 2' })).toBeVisible();
  await host.page.getByRole('button', { name: 'เมนู' }).click();
  await host.page.getByRole('button', { name: 'ปิดโต๊ะ' }).click();
  await host.page.getByRole('dialog', { name: /ปิดโต๊ะนี้/ }).getByRole('button', { name: 'ปิดโต๊ะ' }).click();
  await expect(two.page.getByText('โต๊ะปิดแล้ว')).toBeVisible();
});
