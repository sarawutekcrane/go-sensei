import { useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import type { Side } from '@go-sensei/board';
import { useDropOnTurn } from '../MatchScreen.tsx';
import { SquareBoard } from './SquareBoard.tsx';

/** A move as the squares a piece visits, with whatever the game needs to play it. */
export interface Route<M> { path: readonly number[]; move: M }

const DRAG_FROM = 6;

/**
 * A board on which pieces are moved: tap a piece and then a square, or drag it. A move with several jumps can be
 * played one stop at a time, or at once by tapping its last square when only one way leads there.
 */
export function MoveBoard<M>({ label, className, bottom, routes, active, legal, animate, moves, last, piece, square, onMove, onStuck, choose }: {
  label: string;
  className: string;
  bottom: Side;
  /** Every legal move. */
  routes: readonly Route<M>[];
  active: boolean;
  legal: boolean;
  animate: boolean;
  /** Number of moves so far. */
  moves: number;
  last: readonly number[] | null;
  piece: (at: number) => { label: string; content: ReactNode } | null;
  square: (at: number) => { label: string; className?: string };
  onMove: (move: M) => void;
  /** A piece was tapped that has no move now. */
  onStuck?: (at: number) => void;
  /** Asks which of several moves along the same squares is meant, such as a promotion. */
  choose?: (options: readonly Route<M>[], answer: (m: M) => void) => void;
}) {
  const [way, setWay] = useState<readonly number[]>([]);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const press = useRef<{ at: number; x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const skipClick = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  // A new position clears a half-made choice and slides the piece that moved, unless a finger already carried it there.
  const shown = useRef({ moves, last });
  useLayoutEffect(() => {
    setWay([]);
    setDrag(null);
    press.current = null;
    // A call that moves no piece keeps the last move as it was.
    const forward = moves === shown.current.moves + 1 && last !== shown.current.last;
    shown.current = { moves, last };
    const carried = dragged.current;
    dragged.current = false;
    if (!animate || !last || !forward || carried) return;
    const to = last[last.length - 1]!;
    const el = box.current?.querySelector<HTMLElement>(`[data-at="${to}"] .piece`);
    if (!el) return;
    const turn = bottom === 0 ? 1 : -1;
    const size = el.parentElement!.clientWidth;
    el.animate(last.map((at) => ({ transform: `translate(${((at % 8) - (to % 8)) * turn * size}px, ${((at >> 3) - (to >> 3)) * turn * size}px)` })), { duration: 180 * (last.length - 1) + 60, easing: 'ease-in-out' });
  }, [moves]);

  const starts = (prefix: readonly number[], r: Route<M>) => prefix.every((at, i) => r.path[i] === at);
  const open = active ? routes : [];
  const going = way.length > 0 ? open.filter((r) => starts(way, r)) : [];
  const next = new Set(going.map((r) => r.path[way.length]!));
  const ends = new Set(going.map((r) => r.path[r.path.length - 1]!));

  const play = (options: readonly Route<M>[], byHand: boolean) => {
    dragged.current = byHand;
    if (options.length > 1 && choose) {
      setWay([]);
      choose(options, onMove);
    } else onMove(options[0]!.move);
  };
  const tap = (at: number, byHand = false) => {
    if (!active) return;
    if (next.has(at)) {
      const longer = [...way, at];
      const options = going.filter((r) => starts(longer, r));
      if (options.some((r) => r.path.length > longer.length)) return setWay(longer);
      return play(options, byHand);
    }
    // The last stop may be tapped directly when it can only be reached in one way.
    const direct = going.filter((r) => r.path[r.path.length - 1] === at);
    if (direct.length === 1) return play(direct, byHand);
    if (open.some((r) => r.path[0] === at)) return setWay(way.length === 1 && way[0] === at && !byHand ? [] : [at]);
    if (piece(at) && !byHand) onStuck?.(at);
    setWay([]);
  };

  const squareAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-at]');
    return el && box.current?.contains(el) ? Number(el.dataset.at) : null;
  };
  const down = (e: PointerEvent) => {
    skipClick.current = false;
    const at = squareAt(e.clientX, e.clientY);
    const here = way.length > 1 ? way[way.length - 1] : at;
    if (at === null || at !== here || !e.isPrimary || !(way.length > 1 || open.some((r) => r.path[0] === at))) return;
    press.current = { at, x: e.clientX, y: e.clientY, moved: false };
  };
  const slide = (e: PointerEvent) => {
    const p = press.current;
    if (!p) return;
    const [x, y] = [e.clientX - p.x, e.clientY - p.y];
    if (!p.moved) {
      if (Math.hypot(x, y) < DRAG_FROM) return;
      p.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      if (way.length < 2) setWay([p.at]);
    }
    setDrag({ x, y });
  };
  const up = (e: PointerEvent) => {
    const p = press.current;
    press.current = null;
    setDrag(null);
    if (!p?.moved) return;
    skipClick.current = true; // The browser may still report a click on the square where the finger was lifted.
    const at = squareAt(e.clientX, e.clientY);
    if (at !== null && at !== p.at) tap(at, true);
  };
  const cancel = () => {
    press.current = null;
    setDrag(null);
  };
  useDropOnTurn(cancel); // The chosen piece stays chosen.

  const from = way[0];
  const stand = way[way.length - 1];
  return (
    <div ref={box} className={`move-board ${drag ? 'dragging' : ''}`} onPointerDown={down} onPointerMove={slide} onPointerUp={up} onPointerCancel={cancel}>
      <SquareBoard className={className} label={label} bottom={bottom} onSquare={(at) => { if (!skipClick.current) tap(at); skipClick.current = false; }} square={(at) => {
        // While a longer move is being chosen, its piece already stands on the last chosen square.
        const p = way.length > 1 ? (at === stand ? piece(from!) : at === from ? null : piece(at)) : piece(at);
        const s = square(at);
        const mark = legal && next.has(at) ? 'next' : legal && way.length > 0 && ends.has(at) ? 'end' : '';
        const mine = open.some((r) => r.path[0] === at);
        return {
          label: `${s.label} ${p?.label ?? ''} ${legal && next.has(at) ? '•' : ''}`.trim(),
          className: `${s.className ?? ''} ${at === stand && way.length > 0 ? 'chosen' : ''} ${way.includes(at) && at !== stand ? 'passed' : ''} ${legal && mine && way.length === 0 ? 'can-move' : ''} ${mark} ${last && (at === last[0] || at === last[last.length - 1]) ? 'last' : ''}`,
          content: <>
            {p && <span className="piece" style={drag && at === stand ? { transform: `translate(${drag.x}px, ${drag.y}px)`, zIndex: 3 } : undefined}>{p.content}</span>}
            {mark && <i className="mark" />}
          </>,
        };
      }} />
    </div>
  );
}
