import { readFileSync } from 'node:fs';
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

/** Which number a recording says, by a checksum of the recording. */
const SPOKEN = Object.fromEntries((['th', 'en'] as const).flatMap((lang) => {
  const file = readFileSync(new URL(`../apps/web/src/voice/bingo-${lang}.bin`, import.meta.url));
  let from = 75 * 4;
  return Array.from({ length: 75 }, (_, i) => {
    const clip = file.subarray(from, from += file.readUInt32LE(i * 4));
    return [clip.reduce((sum, byte) => (sum * 31 + byte) % 1e9, 7), `${lang} ${i + 1}`];
  });
}));

/** Notes what the browser really starts to play and what is cut off. Call it before the page is opened. */
export async function listen(page: Page) {
  await page.addInitScript(() => {
    const played: { id: number; at: number; long: number; ended: number | null; state: string }[] = [];
    Object.assign(window, { played });
    const ids = new WeakMap<AudioBuffer, number>();
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function (data: ArrayBuffer) {
      const id = new Uint8Array(data).reduce((sum, byte) => (sum * 31 + byte) % 1e9, 7);
      const clip = await decode.call(this, data);
      // A recording without sound is not a number that can be heard.
      if (clip.getChannelData(0).some((v) => Math.abs(v) > 0.1)) ids.set(clip, id);
      return clip;
    };
    const { start } = AudioBufferSourceNode.prototype;
    AudioBufferSourceNode.prototype.start = function () {
      start.call(this);
      const id = this.buffer && ids.get(this.buffer);
      if (id === undefined || id === null) return;
      const one = { id, at: performance.now(), long: this.buffer!.duration * 1000, ended: null as number | null, state: this.context.state };
      played.push(one);
      this.addEventListener('ended', () => { one.ended = performance.now(); });
    };
  });
  const raw = () => page.evaluate(() => (window as unknown as { played: { id: number; at: number; long: number; ended: number | null; state: string }[] }).played);
  return { raw, said: async () => (await raw()).filter((p) => p.state === 'running').map((p) => SPOKEN[p.id]) };
}

/** Notes every winner's effect: the words it shows and how often its sound was played. Call it before the page is opened. */
export async function cheers(page: Page) {
  await page.addInitScript(() => {
    const seen = { words: [] as string[], sounds: 0 };
    Object.assign(window, { seen });
    new MutationObserver((all) => {
      for (const { addedNodes } of all) for (const n of addedNodes) if (n instanceof HTMLElement && n.dataset.testid === 'win') seen.words.push(n.dataset.text!);
    }).observe(document, { childList: true, subtree: true });
    const { start } = OscillatorNode.prototype;
    OscillatorNode.prototype.start = function (at) {
      if (this.frequency.value === 2637) seen.sounds++; // The highest note belongs to this sound alone.
      start.call(this, at);
    };
  });
  return () => page.evaluate(() => (window as unknown as { seen: { words: string[]; sounds: number } }).seen);
}
