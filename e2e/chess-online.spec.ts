import { expect, test, type Browser } from '@playwright/test';
import { myTurn } from './helpers.ts';
import { at, line, play } from './moves.ts';

const player = async (browser: Browser) => (await browser.newContext()).newPage();

test('friends play chess to mate, and one claims a draw in the rematch', async ({ browser }) => {
  const [one, two] = [await player(browser), await player(browser)];
  await one.goto('#/chess/new-room');
  await one.getByRole('button', { name: 'สร้างห้อง' }).click();
  const code = (await one.getByTestId('room-code').textContent())!;
  await two.goto(`#/chess/online/${code}`);
  await two.getByRole('button', { name: 'เข้าร่วมเกม' }).click();
  await expect(myTurn(one)).toBeVisible();

  const game = async (moves: number[][], sides: typeof one[]) => {
    for (const [i, path] of moves.entries()) {
      const [mover, watcher] = [sides[i % 2]!, sides[(i + 1) % 2]!];
      await expect(myTurn(mover)).toBeVisible();
      await play(mover, path);
      await expect(at(watcher, path[1]!)).toHaveClass(/last/);
    }
  };
  await game(line('f2f3 e7e5 g2g4 d8h4'), [one, two]);
  await expect(one.getByTestId('result')).toHaveText(/^ผู้ทดสอบ( \d)? แพ้$/);
  await expect(two.getByTestId('result')).toHaveText(/^ผู้ทดสอบ( \d)? ชนะ$/);
  await one.getByRole('button', { name: 'ชวนเล่นอีกครั้ง' }).click();
  await two.getByRole('button', { name: 'ตกลง', exact: true }).click();
  await game(line('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'), [two, one]);
  await two.getByRole('button', { name: 'ขอเสมอตามกติกา' }).click();
  await expect(one.getByTestId('result')).toHaveText('เสมอ');
});
