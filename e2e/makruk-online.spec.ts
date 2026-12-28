import { expect, test, type Browser } from '@playwright/test';
import { myTurn } from './helpers.ts';
import { at, play } from './moves.ts';
import { MATE, NO_BIA } from './makruk-moves.ts';

const player = async (browser: Browser) => (await browser.newContext()).newPage();

test('friends play Makruk to mate, and count in the rematch', async ({ browser }) => {
  const [one, two] = [await player(browser), await player(browser)];
  await one.goto('#/makruk/new-room');
  await one.getByRole('button', { name: 'สร้างห้อง' }).click();
  const code = (await one.getByTestId('room-code').textContent())!;
  await two.goto(`#/makruk/online/${code}`);
  await two.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(myTurn(one)).toBeVisible();

  const game = async (moves: readonly (readonly [number, number])[], sides: typeof one[]) => {
    for (const [i, path] of moves.entries()) {
      const [mover, watcher] = [sides[i % 2]!, sides[(i + 1) % 2]!];
      await play(mover, path);
      await expect(at(watcher, path[1])).toHaveClass(/last/);
      if (i < moves.length - 1) await expect(myTurn(watcher)).toBeVisible();
    }
  };
  await game(MATE, [one, two]);
  await expect(one.getByTestId('result')).toHaveText(/^ผู้ทดสอบ( \d)? แพ้$/);
  await expect(two.getByTestId('result')).toHaveText(/^ผู้ทดสอบ( \d)? ชนะ$/);

  await one.getByRole('button', { name: 'ชวนเล่นอีกครั้ง' }).click();
  await two.getByRole('button', { name: 'ตกลง', exact: true }).click();
  await expect(myTurn(two)).toBeVisible(); // Sides are swapped.
  await game(NO_BIA, [two, one]);
  await two.getByRole('button', { name: 'เริ่มนับศักดิ์กระดาน' }).click();
  await expect(one.getByText('ศักดิ์กระดาน 0/64')).toBeVisible();
  await expect(myTurn(two)).toBeVisible();
  await play(two, [59, 51]);
  await expect(one.getByText('ศักดิ์กระดาน 1/64')).toBeVisible();
  await expect(one.getByRole('button', { name: 'เริ่มนับศักดิ์กระดาน' })).toHaveCount(0);
});
