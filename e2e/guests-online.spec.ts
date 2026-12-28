import { expect, test, type Browser, type Page } from '@playwright/test';

test.skip(!!process.env.E2E_URL, 'Strangers on the real site could be matched with the test');
const player = async (browser: Browser) => (await browser.newContext()).newPage();

test('guests are matched with anyone, and an open room can be found and joined', async ({ browser }) => {
  const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(() => player(browser))) as [Page, Page, Page, Page];
  for (const page of [a, b]) {
    await page.goto('#/othello/online');
    await expect(page.getByRole('button', { name: /^Ranked/ })).toHaveCount(0);
    await page.getByRole('button', { name: /จับคู่กับใครก็ได้/ }).click();
  }
  for (const page of [a, b]) await expect(page.getByRole('timer')).toHaveCount(2);

  await c.goto('#/othello/new-room');
  await c.getByRole('switch', { name: 'ให้ใครก็ได้เข้าร่วม' }).check();
  await c.getByRole('button', { name: 'สร้างห้อง' }).click();
  await expect(c.getByTestId('room-code')).toBeVisible();
  await d.goto('#/othello/online');
  await d.getByRole('button', { name: /ผู้ทดสอบ/ }).first().click();
  await d.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(c.locator('.squares')).toBeVisible();
  await d.goto('#/othello/online');
  await expect(d.getByText('ยังไม่มีห้องที่เปิดรอ')).toBeVisible();
});

test('people who look for a card table meet at one, and a third finds the free seat', async ({ browser }) => {
  const [a, b, c] = await Promise.all([1, 2, 3].map(() => player(browser))) as [Page, Page, Page];
  for (const page of [a, b]) {
    await page.goto('#/dummy/online');
    await page.getByRole('button', { name: /โต๊ะไหนก็ได้/ }).click();
  }
  for (const page of [a, b]) await expect(page).toHaveURL(/#\/dummy\/online\/[A-Z0-9]{10}$/);
  expect(a.url()).toBe(b.url());
  // One of them hosts and may start.
  await expect(async () => expect((await Promise.all([a, b].map((p) => p.getByRole('button', { name: 'เริ่มเล่น' }).count()))).sort()).toEqual([0, 1])).toPass();
  await c.goto('#/dummy/online');
  await c.getByRole('button', { name: /โต๊ะไหนก็ได้/ }).click();
  await expect(c).toHaveURL(a.url());
});
