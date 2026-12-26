import type { Page } from '@playwright/test';

/** Clicks an intersection by geometry, the way a finger would. The viewBox maps board units to pixels. */
export async function tap(page: Page, x: number, y: number) {
  const board = page.getByTestId('board');
  const box = (await board.boundingBox())!;
  const [min, , span] = (await board.getAttribute('viewBox'))!.split(' ').map(Number) as [number, number, number];
  await page.mouse.click(box.x + ((x - min) / span) * box.width, box.y + ((y - min) / span) * box.height);
}

export const stone = (page: Page, name: string) => page.locator(`[data-stone="${name}"]`);
