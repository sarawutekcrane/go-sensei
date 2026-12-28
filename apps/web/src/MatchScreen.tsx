import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';

/** Runs once when the screen has turned or changed its size, not for every step on the way there. */
function onTurn(run: () => void) {
  let wide = innerWidth > innerHeight;
  const check = () => {
    if (wide === innerWidth > innerHeight) return;
    wide = !wide;
    run();
  };
  addEventListener('resize', check);
  return () => removeEventListener('resize', check);
}

/** The same limit at which the style sheet puts the controls beside the board. */
const WIDE = '(min-aspect-ratio: 11/10)';
export const useWide = () => useSyncExternalStore((changed) => {
  const query = matchMedia(WIDE);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
}, () => matchMedia(WIDE).matches);

/** Lets go of a piece or card that is being dragged when the screen turns: the browser may not report the end of the touch. */
export function useDropOnTurn(drop: () => void) {
  const latest = useRef(drop);
  latest.current = drop;
  useEffect(() => onTurn(() => latest.current()), []);
}

/**
 * Holds the page still while a game is on the screen. The match is fixed to the visible part of the window, so browser
 * bars that come and go cannot scroll it, and a turn of the phone never leaves the page shifted under the finger.
 */
export function useStillPage() {
  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.add('in-match');
    let timer = 0;
    const settle = () => {
      if (scrollX !== 0 || scrollY !== 0) scrollTo(0, 0);
    };
    settle();
    const stop = onTurn(() => {
      // Cards must not glide to their new places while the screen itself is turning.
      classList.add('turning');
      settle();
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        settle();
        classList.remove('turning');
      }, 400);
    });
    return () => {
      stop();
      clearTimeout(timer);
      classList.remove('in-match', 'turning');
    };
  }, []);
}

/**
 * Keeps the size of an element in two of its style properties, for everything inside to be sized from. They are set before
 * the picture is drawn, and only when the size really changes.
 */
export function useSize(ref: RefObject<HTMLElement | null>, width: string, height: string) {
  useLayoutEffect(() => {
    const el = ref.current!;
    let last = '';
    const measure = () => {
      const [w, h] = [Math.floor(el.clientWidth), Math.floor(el.clientHeight)];
      if (w === 0 || h === 0 || last === `${w} ${h}`) return;
      last = `${w} ${h}`;
      el.style.setProperty(width, `${w}px`);
      el.style.setProperty(height, `${h}px`);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
}

/**
 * The screen of a running card game: a slim bar, the table, and the controls. `--aw` and `--ah` hold the size of the
 * middle part, and everything on it is sized from them. Board games use BoardScreen.
 */
export function MatchScreen({ className, bar, stage, stageClass = '', children, dialogs }: {
  className: string; bar: ReactNode; stage: ReactNode; stageClass?: string; children: ReactNode; dialogs?: ReactNode;
}) {
  useStillPage();
  const area = useRef<HTMLDivElement>(null);
  useSize(area, '--aw', '--ah');
  return (
    <main className={`match ${className}`}>
      <header className="match-bar">{bar}</header>
      <div className={`board-area ${stageClass}`} ref={area}>{stage}</div>
      <section className="controls">{children}</section>
      {dialogs}
    </main>
  );
}
