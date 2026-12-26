import { expect, test, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stone, tap } from './helpers.ts';

test.skip(!!process.env.E2E_URL, 'Uses the local test server and its stand-in for sign-in');
const IDENTITY = 'http://localhost:8788';
const player = async (browser: Browser) => (await browser.newContext()).newPage();

/** A page of someone who is already signed in. */
async function signedIn(browser: Browser, name: string, email = `${name.replace(/\W/g, '')}-${Math.random()}@example.com`) {
  const page = await player(browser);
  const { refreshToken } = await (await page.request.get(`${IDENTITY}/person?email=${email}&name=${encodeURIComponent(name)}`)).json();
  await page.addInitScript(([refresh, address]) => { if (!localStorage.getItem('einsun-account')) localStorage.setItem('einsun-account', JSON.stringify({ refresh, email: address, verified: true })); }, [refreshToken, email]);
  await page.goto('#/account');
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  return { page, code: (await page.getByTestId('member-code').textContent())! };
}

test('someone signs up by email, confirms it, sets a profile, and can delete the account', async ({ browser }) => {
  const page = await player(browser);
  const email = `new-${Math.random()}@example.com`;
  await page.goto('#/');
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await page.getByLabel('อีเมล').fill(email);
  await page.getByLabel('รหัสผ่าน').fill('wrong-one');
  await page.getByRole('button', { name: 'เข้าสู่ระบบ', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('ไม่ถูกต้อง');
  await page.getByRole('button', { name: 'ยังไม่มีบัญชี' }).click();
  await page.getByRole('button', { name: 'สมัครสมาชิก' }).click();
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole('button', { name: 'ยืนยันแล้ว' }).click();
  await expect(page.getByText('ยังไม่ได้ยืนยัน')).toBeVisible();
  await page.request.get(`${IDENTITY}/verify?email=${email}`);
  await page.getByRole('button', { name: 'ยืนยันแล้ว' }).click();
  await page.getByLabel('ชื่อที่แสดง').fill('มะลิ');
  await page.getByLabel('purple').check({ force: true });
  await page.getByRole('button', { name: 'บันทึก' }).click();
  await expect(page.getByText('บันทึกแล้ว')).toBeVisible();
  await page.reload();
  await expect(page.getByText('มะลิ')).toBeVisible();
  await page.getByRole('button', { name: 'ลบบัญชี' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'ลบบัญชี' }).click();
  await expect(page.getByLabel('อีเมล')).toBeVisible();
});

test('signing in with Google returns to the same screen, and a foreign answer is refused', async ({ browser }) => {
  const page = await player(browser);
  await page.goto('#/account');
  await page.getByRole('button', { name: 'ใช้บัญชี Google' }).click();
  await expect(page.getByText('Google Player')).toBeVisible();
  expect(page.url()).toMatch(/#\/account$/);
  await page.getByRole('button', { name: 'ออกจากระบบ' }).click();
  await page.goto('licenses.txt');
  await page.goto('#state=abc&id_token=a.b.c');
  await expect(page.getByRole('button', { name: 'เข้าสู่ระบบ' })).toBeVisible();
  expect(page.url()).not.toContain('id_token');
});

test('friends find each other by code, see who is online, and one invites the other to a game', async ({ browser }) => {
  const [a, b] = [await signedIn(browser, 'Friend A'), await signedIn(browser, 'Friend B')];
  await a.page.goto('#/friends');
  await a.page.getByLabel(/รหัสสมาชิก/).fill(b.code);
  await a.page.getByRole('button', { name: 'เพิ่ม' }).click();
  await expect(a.page.getByText('รอตอบรับ')).toBeVisible();
  await b.page.goto('#/friends');
  await b.page.getByRole('button', { name: 'รับ', exact: true }).click();
  for (const { page } of [a, b]) await expect(page.locator('.people').getByText('ออนไลน์')).toBeVisible();

  await a.page.goto('#/othello/new-room');
  await a.page.getByRole('button', { name: 'สร้างห้อง' }).click();
  await a.page.getByRole('button', { name: 'เชิญ' }).click();
  await expect(b.page.getByRole('alert')).toContainText('Friend A ชวนคุณเล่นโอเทลโล');
  await b.page.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await b.page.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(a.page.getByTestId('side-1')).toContainText('Friend B');
  await expect(b.page.getByTestId('side-0')).toContainText('Friend A');
  await b.page.close();
  await a.page.goto('#/friends');
  await expect(a.page.getByText('ออฟไลน์')).toBeVisible();
});

test('two members play ranked: no undo or pause, both ratings move, and the board lists them', async ({ browser }) => {
  const [a, b] = [await signedIn(browser, 'Ranked A'), await signedIn(browser, 'Ranked B')];
  for (const { page } of [a, b]) {
    await page.goto('#/othello/online');
    await page.getByRole('button', { name: /^Ranked/ }).click();
  }
  for (const { page } of [a, b]) {
    await expect(page.locator('.squares')).toBeVisible();
    await expect(page.getByRole('button', { name: 'ขอย้อน' })).toHaveCount(0);
  }
  await a.page.getByRole('button', { name: 'เมนู' }).click();
  await expect(a.page.getByRole('button', { name: 'ขอหยุดเกม' })).toHaveCount(0);
  await a.page.getByRole('button', { name: 'ยอมแพ้' }).click();
  await a.page.getByRole('dialog').getByRole('button', { name: 'ยอมแพ้' }).click();
  await expect(a.page.getByText('เรตติ้ง -16')).toBeVisible();
  await expect(b.page.getByText('เรตติ้ง +16')).toBeVisible();
  await b.page.goto('#/account');
  await expect(b.page.getByText('ชนะ · Ranked A (+16)')).toBeVisible();
  await b.page.goto('#/ranking/othello');
  await b.page.getByText('เดือนนี้', { exact: true }).click();
  await expect(b.page.locator('.ranking')).toContainText('Ranked B');
});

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
  await d.getByRole('button', { name: /ผู้เล่นทั่วไป/ }).first().click();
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

test('hands at a card table reach the statistics once the member gets up', async ({ browser }) => {
  const { page } = await signedIn(browser, 'Card Player');
  await page.goto('#/poker/online');
  await page.getByRole('button', { name: /จับคู่ฝีมือใกล้กัน/ }).click();
  await expect(page.getByText('สถิติของคุณในเกมนี้ยังน้อย')).toBeVisible();
  await page.goto('#/poker/new-room');
  await page.getByLabel('ที่นั่ง 2').selectOption('1');
  await page.getByText('เร็ว', { exact: true }).click();
  await page.getByRole('button', { name: 'เปิดโต๊ะ' }).click();
  await page.getByRole('button', { name: 'เริ่มเล่น' }).click();
  const over = page.getByTestId('hand-result');
  for (let i = 0; i < 100 && !(await over.isVisible()); i++) {
    const move = page.getByRole('button', { name: /^(Call|Check)/ });
    if (await move.isVisible()) await move.click({ timeout: 1000 }).catch(() => undefined);
    await page.waitForTimeout(100);
  }
  await expect(over).toBeVisible();
  await page.getByRole('button', { name: 'เมนู' }).click();
  await page.getByRole('button', { name: 'ลุกจากโต๊ะ' }).click();
  await page.getByRole('button', { name: 'ลุกจากโต๊ะ' }).last().click();
  await expect(page).toHaveURL(/#\/poker$/);
  await page.goto('#/account');
  const row = page.getByRole('row', { name: /โป๊กเกอร์.*มี AI ร่วมโต๊ะ/ });
  await expect(row).toContainText('BB ต่อ 100 มือ');
  await expect(page.getByText(/^เล่น 1 มือ ชนะ [01]$/)).toBeVisible();
});

test('members play ranked Go, and an open Go room is found by a stranger', async ({ browser }) => {
  const [a, b] = await Promise.all([signedIn(browser, 'Go One'), signedIn(browser, 'Go Two')]);
  for (const { page } of [a, b]) {
    await page.goto('#/online');
    await page.getByRole('button', { name: /^Ranked/ }).click();
  }
  await expect(a.page.getByRole('button', { name: 'ผ่าน' })).toBeVisible();
  const [black, white] = (await a.page.getByRole('button', { name: 'ผ่าน' }).isEnabled()) ? [a.page, b.page] : [b.page, a.page];
  await expect(white.getByText(/Go (One|Two) 1200/)).toBeVisible();
  await expect(black.getByRole('button', { name: 'ขอย้อน' })).toHaveCount(0);
  await tap(black, 4, 4);
  await expect(stone(white, 'B-E5')).toBeVisible();
  await white.getByRole('button', { name: 'ผ่าน' }).click();
  await black.getByRole('button', { name: 'ผ่าน' }).click();
  await black.getByRole('button', { name: 'ยอมรับผล' }).click();
  await expect(white.getByText(/อีกฝ่ายยอมรับคะแนนนี้แล้ว/)).toBeVisible();
  await white.getByRole('button', { name: 'ยอมรับผล' }).click();
  await expect(black.getByText('เรตติ้ง +16')).toBeVisible();
  await expect(white.getByText('เรตติ้ง -16')).toBeVisible();
  await black.goto('#/ranking/go');
  await expect(black.locator('.ranking')).toContainText('1216');

  await a.page.goto('#/online-new');
  await a.page.getByRole('switch', { name: 'ให้ใครก็ได้เข้าร่วม' }).check();
  await a.page.getByRole('button', { name: 'สร้างห้อง' }).click();
  await expect(a.page.getByTestId('room-code')).toBeVisible();
  const guest = await player(browser);
  await guest.goto('#/online');
  await guest.getByRole('button', { name: /Go One.*9×9/ }).click();
  await guest.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(a.page.getByText('ตาของคุณ')).toBeVisible();
});

test('only the owner sees the administration page, handles reports, pauses a game and saves a backup', async ({ browser }) => {
  const name = `Named ${Math.random().toString(36).slice(2, 8)}`;
  const [owner, other] = [await signedIn(browser, 'Owner', 'owner@example.com'), await signedIn(browser, name)];
  await expect(other.page.getByRole('button', { name: 'ดูแลระบบ' })).toHaveCount(0);
  await other.page.goto('#/admin');
  await expect(other.page.getByText('หน้านี้สำหรับเจ้าของระบบเท่านั้น')).toBeVisible();

  await owner.page.goto(`#/player/${other.code}`);
  await owner.page.getByRole('button', { name: 'รายงานผู้เล่น' }).click();
  await owner.page.getByRole('button', { name: 'ชื่อหรือรูปไม่เหมาะสม' }).click();
  await owner.page.goto('#/account');
  await owner.page.getByRole('button', { name: 'ดูแลระบบ' }).click();
  await expect(owner.page.getByText(/ห้องใหม่.*\/ 1,000/)).toBeVisible();
  const report = owner.page.getByRole('listitem').filter({ hasText: name });
  await expect(report).toContainText('ถูกรายงานโดย 1 คน');
  await report.getByRole('button', { name: 'ดูแล้ว' }).click();
  await expect(report).toHaveCount(0);

  const makruk = owner.page.getByRole('switch', { name: /หมากรุกไทย/ });
  await makruk.click();
  await expect(makruk).not.toBeChecked();
  const create = async () => {
    await other.page.goto('#/makruk/new-room');
    await other.page.getByRole('button', { name: 'สร้างห้อง' }).click();
  };
  await create();
  await expect(other.page.getByText('ปิดห้องออนไลน์ของเกมนี้ชั่วคราว')).toBeVisible();
  await makruk.click();
  await expect(makruk).toBeChecked();
  await create();
  await expect(other.page.getByTestId('room-code')).toBeVisible();

  const [file] = await Promise.all([owner.page.waitForEvent('download'), owner.page.getByRole('button', { name: 'สำรองข้อมูลสมาชิก' }).click()]);
  const saved = JSON.parse(readFileSync((await file.path())!, 'utf8'));
  expect(saved.tables.users.some((u: { name: string }) => u.name === name)).toBe(true);
  for (const [width, height] of [[320, 568], [568, 320]] as const) {
    await owner.page.setViewportSize({ width, height });
    expect(await owner.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await owner.page.setViewportSize({ width: 390, height: 844 });
  await owner.page.screenshot({ path: 'test-results/admin.png', fullPage: true });
});

test('account screens fit small phones', async ({ browser }) => {
  const { page } = await signedIn(browser, 'Layout Tester');
  for (const width of [320, 390, 844]) {
    await page.setViewportSize({ width, height: width === 844 ? 390 : 700 });
    for (const path of ['account', 'friends', 'ranking', 'othello/online', 'othello/new-room', '']) {
      await page.goto(`#/${path}`);
      await page.waitForTimeout(150);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});
