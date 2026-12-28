import { useEffect } from 'react';
import { go } from './router.ts';

/** Phones use the outer edge of the screen for their own back gesture, so a swipe that starts there is left to them. */
const EDGE = 28;
const LENGTH = 80;
const LONGEST = 800;

/** Things that a sideways finger already moves. */
const OWN_SWIPE = 'input, select, textarea, dialog, .board, .banner, [draggable="true"]';

const scrollsSideways = (from: Element | null) => {
  for (let el = from; el && el !== document.body; el = el.parentElement) if (el.scrollLeft > 0) return true;
  return false;
};

/** While `on`, a clear swipe from left to right leads to the page of all games. It never blocks scrolling or a tap. */
export function useSwipeHome(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let from: { x: number; y: number; at: number } | null = null;
    const start = (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0]!;
      const el = e.target instanceof Element ? e.target : null;
      from = e.touches.length === 1 && x > EDGE && !el?.closest(OWN_SWIPE) && !document.querySelector('dialog[open]') && !scrollsSideways(el) ? { x, y, at: e.timeStamp } : null;
    };
    const end = (e: TouchEvent) => {
      const { clientX, clientY } = e.changedTouches[0]!;
      const swipe = from && e.touches.length === 0 && e.timeStamp - from.at < LONGEST && clientX - from.x >= LENGTH && Math.abs(clientY - from.y) < (clientX - from.x) / 2;
      from = null;
      if (swipe) go('');
    };
    const cancel = () => { from = null; };
    addEventListener('touchstart', start, { passive: true });
    addEventListener('touchend', end, { passive: true });
    addEventListener('touchcancel', cancel, { passive: true });
    return () => {
      removeEventListener('touchstart', start);
      removeEventListener('touchend', end);
      removeEventListener('touchcancel', cancel);
    };
  }, [on]);
}

const GO_SCREENS = new Set(['go', 'ai', 'local', 'online-new', 'history']);
const SETUPS = new Set(['', 'ai', 'local', 'new-room']);

/** The first screen of a game and the screens before a match. A running match, or a room, is never one of them. */
export const beforeMatch = (game: string, [name = '', view = '', arg]: readonly string[]) => (game === 'go'
  ? GO_SCREENS.has(name) || (name === 'online' && !view) : SETUPS.has(view) || (view === 'online' && !arg));
