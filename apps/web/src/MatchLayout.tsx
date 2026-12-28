import { useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Color, GameState } from '@go-sensei/rules';
import { go } from './router.ts';
import { useTimeText, type Faces } from './Clock.tsx';
import { useMyName } from './nickname.tsx';
import { useSettings } from './settings.tsx';
import type { Opponent } from './storage.ts';
import { BoardScreen } from './BoardScreen.tsx';
import { Fullscreen } from './Fullscreen.tsx';
import { PlacingChoice, Sheet, StoneIcon, useColorName } from './ui.tsx';

const MAX_ZOOM = 3;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(1, z));

export interface Zoom { value: number; step: (by: number) => void }

/** Zoom by button or pinch, keeping the point under the fingers in place. One finger pans by native scrolling. */
function useBoardZoom() {
  const scroller = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(1);
  const current = useRef(1);

  const apply = (next: number, fx?: number, fy?: number) => {
    const el = scroller.current;
    const z = clampZoom(next);
    if (!el || z === current.current) return;
    const x = fx ?? el.clientWidth / 2;
    const y = fy ?? el.clientHeight / 2;
    const ratio = z / current.current;
    const left = (el.scrollLeft + x) * ratio - x;
    const top = (el.scrollTop + y) * ratio - y;
    current.current = z;
    flushSync(() => setValue(z));
    el.scrollTo(left, top);
  };

  useEffect(() => {
    const el = scroller.current!;
    let pinch: { distance: number; zoom: number } | null = null;
    const distance = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const start = (e: TouchEvent) => { pinch = e.touches.length === 2 ? { distance: distance(e.touches), zoom: current.current } : null; };
    const move = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const t = e.touches;
      apply(pinch.zoom * distance(t) / pinch.distance, (t[0]!.clientX + t[1]!.clientX) / 2 - r.left, (t[0]!.clientY + t[1]!.clientY) / 2 - r.top);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', start, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', start);
    };
  }, []);

  return { scroller, zoom: { value, step: (by: number) => apply(current.current + by) } satisfies Zoom };
}

/**
 * A match of Go on the screen that all board games share. "fixed" keeps everything on one screen; "flow" lets longer
 * content, such as the score count, scroll.
 */
export function MatchLayout({ state, ai, you, names, turn, clocks, board, children, tools, actions, menu, title, variant = 'fixed', toolsFirst = false, back }: {
  state: GameState;
  ai?: Opponent;
  /** The colour of the person at this device in an online game. */
  you?: Color;
  /** Player names, when they are not simply the colours. */
  names?: Record<Color, string>;
  turn?: Color;
  title?: string;
  /** Both players' time in a timed game. */
  clocks?: Faces | null;
  board: ReactNode;
  /** Turn, notices and explanations. */
  children?: ReactNode;
  /** The toolbar; receives the zoom control. */
  tools?: (zoom: Zoom) => ReactNode;
  /** What the player can do besides the toolbar. */
  actions?: ReactNode;
  /** Extra entries for the overflow menu. */
  menu?: (close: () => void) => ReactNode;
  variant?: 'fixed' | 'flow';
  /** Keeps the toolbar next to the board when the phone is upright. */
  toolsFirst?: boolean;
  /** Where the arrow leads, when that is not Go's home screen. */
  back?: string;
}) {
  const { t } = useSettings();
  const name = useColorName();
  const me = useMyName();
  const timeText = useTimeText();
  const { scroller, zoom } = useBoardZoom();
  const [open, setOpen] = useState(false);
  const { config, captures } = state;
  const close = () => setOpen(false);
  const player = (c: Color) => ({
    active: turn === c,
    content: <><StoneIcon color={c} /><strong>{names ? names[c] : !ai ? name(c) : ai.human === c ? me : 'AI'}</strong><span aria-label={t('captured', { n: captures[c] })}><i>{t('capturedWord')} </i>{captures[c]}</span></>,
  });

  return (
    <BoardScreen className="go-game" flow={variant === 'flow'} toolsFirst={toolsFirst} title={title} me={(ai?.human ?? you) === 'W' ? 1 : 0} clocks={clocks}
      onBack={() => go(back ?? 'go')} backLabel={t(back === undefined ? 'home' : 'back')} onMenu={() => setOpen(true)}
      stage={<div className={`board-scroll ${zoom.value > 1 ? 'zoomed' : ''}`} ref={scroller}><div style={{ width: `${zoom.value * 100}%` }}>{board}</div></div>}
      players={[player('B'), player('W')]} info={children} actions={<>{tools && <div className="tools">{tools(zoom)}</div>}{actions}</>}
      dialogs={open && (
        <Sheet title={t('menu')} onClose={close}>
          <p className="help">{config.size}×{config.size} · {t(config.rules)} · {t('rowKomi')} {config.komi}{config.handicap > 0 && ` · ${t('handicap')} ${config.handicap}`}{config.time && <><br />{t('timeLimit')}: {timeText(config.time)}</>}
            {ai && <><br />{t('engine')}: {ai.engine === 'katago' ? 'KataGo' : t('lightName')} · {t('level')} {ai.level}</>}<br />{t('autosaved')}</p>
          {menu?.(close)}
          <PlacingChoice />
          <Fullscreen />
        </Sheet>
      )} />
  );
}

export function ZoomButtons({ zoom }: { zoom: Zoom }) {
  const { t } = useSettings();
  return (
    <>
      <button className="btn zoom" aria-label={t('zoomOut')} disabled={zoom.value <= 1} onClick={() => zoom.step(-0.5)}>−</button>
      <button className="btn zoom" aria-label={t('zoomIn')} disabled={zoom.value >= MAX_ZOOM} onClick={() => zoom.step(0.5)}>+</button>
    </>
  );
}
