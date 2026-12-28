import { expect, test, type Browser } from '@playwright/test';
import { myTurn } from './helpers.ts';
import { GAME, at, play } from './moves.ts';

const player = async (browser: Browser) => (await browser.newContext()).newPage();

test('friends play a whole game of Thai checkers, refuse a draw, and agree to one in the rematch', async ({ browser }) => {
  const [white, black] = [await player(browser), await player(browser)];
  await white.goto('#/checkers/new-room');
  await white.getByRole('button', { name: 'สร้างห้อง' }).click();
  const code = (await white.getByTestId('room-code').textContent())!;
  await black.goto(`#/checkers/online/${code}`);
  await black.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(myTurn(white)).toBeVisible();

  const offerDraw = async () => {
    await white.getByRole('button', { name: 'เมนู' }).click();
    await white.getByRole('button', { name: 'เสนอเสมอ' }).click();
    await expect(black.getByText('อีกฝ่ายเสนอเสมอ')).toBeVisible();
  };
  for (const [i, path] of GAME.entries()) {
    const [mover, watcher] = i % 2 === 0 ? [white, black] : [black, white];
    if (i === 2) {
      await offerDraw();
      await black.getByRole('button', { name: 'ไม่ตกลง' }).click();
      await expect(black.getByText('อีกฝ่ายเสนอเสมอ')).toBeHidden();
    }
    await play(mover, path);
    await expect(at(watcher, path.at(-1)!).locator('.man')).toBeVisible();
  }
  await expect(white.getByTestId('result')).toHaveText(/^ผู้ทดสอบ( \d)? แพ้8–0$/);
  await expect(black.getByTestId('result')).toHaveText(/^ผู้ทดสอบ( \d)? ชนะ8–0$/);

  await white.getByRole('button', { name: 'ชวนเล่นอีกครั้ง' }).click();
  await black.getByRole('button', { name: 'ตกลง', exact: true }).click();
  await expect(myTurn(black)).toBeVisible(); // Sides are swapped.
  await play(black, GAME[0]);
  await expect(at(white, 44).locator('.man')).toBeVisible();
  await play(white, GAME[1]);
  await offerDraw();
  await black.getByRole('button', { name: 'ตกลง', exact: true }).click();
  await expect(white.getByTestId('result')).toContainText('เสมอ');
  await expect(black.getByText('ตกลงเสมอ')).toBeVisible();
});
