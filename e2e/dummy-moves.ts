import type { Page } from '@playwright/test';

/** Makes one step for this player if it is their turn: knocks or takes when possible, otherwise draws or discards. */
export async function step(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const quick = { timeout: 1000 };
  if (!(await page.locator('.turn-line strong').isVisible())) return;
  try {
    const knock = button('น็อก');
    if ((await knock.isVisible()) && (await knock.isEnabled(quick))) {
      await knock.click(quick);
      await page.locator('.card-choice').first().click(quick);
    } else if (await button('ไม่น็อก').isVisible()) await button('ไม่น็อก').click(quick);
    else if (await page.locator('.pile .open').count()) {
      await page.locator('.pile .open').last().click(quick);
      await page.locator('.card-choice').first().click(quick);
    } else if (await button('จั่วไพ่').isVisible()) await button('จั่วไพ่').click(quick);
    else {
      const marked = page.locator('.hand-cards .on');
      while (await marked.count()) await marked.first().click(quick);
      await page.locator('.hand-cards button').first().click(quick);
      await button('ทิ้งไพ่').click(quick);
    }
  } catch { /* The table changed meanwhile; the next step looks again. */ }
}
