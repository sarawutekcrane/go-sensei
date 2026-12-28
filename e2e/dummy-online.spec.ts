import { expect, test, type Browser } from '@playwright/test';
import { step } from './dummy-moves.ts';

const player = async (browser: Browser) => {
  const page = await (await browser.newContext()).newPage();
  const told: string[] = [];
  page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => void told.push(String(payload))));
  return { page, told };
};

test('two people and a computer player finish a round online, and closed cards stay secret', async ({ browser }) => {
  test.setTimeout(150_000);
  const all = [await player(browser), await player(browser)];
  const [host, two] = all.map((p) => p.page) as [typeof all[0]['page'], typeof all[0]['page']];
  await host.goto('#/dummy/new-room');
  await host.getByRole('group', { name: 'จำนวนที่นั่ง' }).getByText('3').click();
  await host.getByLabel('ที่นั่ง 2').selectOption('5');
  await host.getByText('เร็ว', { exact: true }).click();
  await host.getByRole('button', { name: 'เปิดโต๊ะ' }).click();
  await host.getByRole('button', { name: 'ชวนเพื่อน' }).click();
  const code = (await host.getByTestId('room-code').textContent())!;
  await host.getByRole('button', { name: 'เสร็จ', exact: true }).click();
  await two.goto(`#/dummy/online/${code}`);
  await two.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(host.getByTestId('seat-2')).toContainText('ผู้ทดสอบ 3');
  await host.getByRole('button', { name: 'เริ่มเล่น' }).click();
  await expect(two.locator('[data-hand]')).toHaveCount(9);

  const over = host.getByTestId('hand-result');
  for (let i = 0; i < 2000 && !(await over.isVisible()); i++) {
    await Promise.all([step(host), step(two)]);
    await host.waitForTimeout(30);
  }
  await expect(over.getByRole('listitem')).toHaveCount(3);
  await expect(two.getByTestId('hand-result')).toBeVisible();
  await expect(two.getByRole('button', { name: 'เริ่มมือต่อไป' })).toHaveCount(0); // The host decides when to go on.
  await host.getByRole('button', { name: 'เริ่มมือต่อไป' }).click();
  await expect(two.getByRole('heading', { name: 'มือที่ 2' })).toBeVisible();

  let checked = 0;
  for (const { told } of all) {
    for (const text of told) {
      if (text === 'pong') continue;
      const { room } = JSON.parse(text);
      if (!room?.playing) continue;
      expect(typeof room.hand.stock).toBe('number');
      expect(room.hand.players.filter((p: { cards: unknown; seat: number }) => p.cards && p.seat !== room.you)).toEqual([]);
      checked++;
    }
  }
  expect(checked).toBeGreaterThan(10);
});
