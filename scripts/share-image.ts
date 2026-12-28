/**
 * Draws the picture of link previews from the site's own name, font and game icons. Run it after a change to the games:
 *   npm run build && npm run preview -w @go-sensei/web   (in another window)
 *   node scripts/share-image.ts http://localhost:4173/go-sensei/ apps/web/public/share-1.png
 * Give the file a new number and change it in apps/web/index.html, because apps keep old pictures for long.
 */
import { chromium } from '@playwright/test';

const [url, file] = process.argv.slice(2);
if (!url || !file) throw new Error('Give the address of the site and the file to write');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(url);
await page.waitForSelector('.game-tile .game-icon');
await page.evaluate(async () => {
  const icons = [...document.querySelectorAll('.game-tile .game-icon')].map((icon) => icon.outerHTML).join('');
  document.body.innerHTML = `
    <style>
      body { width: 1200px; height: 630px; display: grid; grid-template-columns: 1fr 470px; align-items: center; gap: 40px; padding: 0 72px; box-sizing: border-box; background: #12302e; color: #f2f7f3; }
      h1 { margin: 0; font-size: 84px; line-height: 1.1; font-weight: 600; }
      p { margin: 28px 0 0; font-size: 34px; line-height: 1.5; color: #f1c75b; }
      p + p { margin-top: 6px; color: #cfe0d9; font-size: 28px; }
      div { display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px; }
      div .game-icon { width: 100%; height: auto; aspect-ratio: 1; border-radius: 30px; }
    </style>
    <main><h1>EinsUn<br>Game Center</h1><p>เกมกระดาน เกมไพ่ และบิงโก</p><p>Board games, card games and Bingo</p></main><div>${icons}</div>`;
  await document.fonts.ready;
});
await page.waitForTimeout(500);
await page.screenshot({ path: file });
await browser.close();
