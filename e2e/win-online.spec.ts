import { expect, test } from '@playwright/test';
import { cheers } from './helpers.ts';

test('online, the winner is celebrated on the own device only, and a reload does not repeat it', async ({ browser }) => {
  const [host, guest] = [await (await browser.newContext()).newPage(), await (await browser.newContext()).newPage()];
  const [hostSeen, guestSeen] = [await cheers(host), await cheers(guest)];
  await host.goto('#/othello/new-room');
  await host.getByRole('button', { name: 'สร้างห้อง' }).click();
  const code = await host.getByTestId('room-code').textContent();
  await guest.goto(`#/othello/online/${code}`);
  await guest.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await guest.getByRole('button', { name: 'เมนู' }).click();
  await guest.getByRole('button', { name: 'ยอมแพ้' }).click();
  await guest.getByRole('dialog').getByRole('button', { name: 'ยอมแพ้' }).click();
  await expect.poll(hostSeen).toEqual({ words: ['ชนะแล้ว!'], sounds: 1 });
  await expect(guest.getByTestId('result')).toBeVisible();
  expect(await guestSeen()).toEqual({ words: [], sounds: 0 });
  await host.reload();
  await expect(host.getByTestId('result')).toBeVisible();
  await host.waitForTimeout(300);
  expect(await hostSeen()).toEqual({ words: [], sounds: 0 });
});
