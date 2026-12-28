import type { Page } from '@playwright/test';

/** Clicks an intersection by geometry, the way a finger would. The viewBox maps board units to pixels. */
export async function tap(page: Page, x: number, y: number) {
  const board = page.getByTestId('board');
  const box = (await board.boundingBox())!;
  const [min, , span] = (await board.getAttribute('viewBox'))!.split(' ').map(Number) as [number, number, number];
  await page.mouse.click(box.x + ((x - min) / span) * box.width, box.y + ((y - min) / span) * box.height);
}

export const stone = (page: Page, name: string) => page.locator(`[data-stone="${name}"]`);

/** The name of the person at this device is marked while it is their turn. */
export const myTurn = (page: Page) => page.locator('.mine .player.active');
export const rivalTurn = (page: Page) => page.locator('.theirs .player.active');

/** Waits until the page has taken in a new window size, as it does before the next picture is shown. */
export const drawn = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

export const SIZES = [[320, 568], [375, 667], [390, 844], [430, 932], [568, 320], [667, 375], [844, 390], [932, 430]] as const;

/** How far the page can be scrolled, down and sideways. */
export const pageScroll = (page: Page) => page.evaluate(() => {
  const d = document.documentElement;
  scrollTo(0, 500);
  return [d.scrollHeight - innerHeight, d.scrollWidth - innerWidth, scrollY].map((n) => Math.max(0, n));
});
