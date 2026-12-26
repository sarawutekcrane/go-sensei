import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Side } from '@go-sensei/board';
import type { Look } from './def.ts';

const STEP: Record<string, readonly [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export interface Square { label: string; className?: string; content?: ReactNode }

/** An 8×8 board of buttons. Squares count from the top left as side 0 sees it; `bottom` turns the board around. */
export function SquareBoard({ label, look, bottom = 0, square, onSquare, className = '' }: {
  label: string; look?: Look; bottom?: Side; square: (at: number) => Square; onSquare: (at: number) => void; className?: string;
}) {
  const [focus, setFocus] = useState(27); // Only one square is in the Tab order; arrows move between them.
  const grid = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent) => {
    const step = STEP[e.key];
    if (!step) return;
    e.preventDefault();
    const x = Math.min(7, Math.max(0, (focus % 8) + step[0]));
    const y = Math.min(7, Math.max(0, Math.floor(focus / 8) + step[1]));
    setFocus(y * 8 + x);
    (grid.current!.children[y * 8 + x] as HTMLElement).focus();
  };
  return (
    <div ref={grid} className={`squares ${className}`} data-look={look} role="group" aria-label={label} onKeyDown={move}>
      {Array.from({ length: 64 }, (_, shown) => {
        const at = bottom === 0 ? shown : 63 - shown;
        const s = square(at);
        return (
          <button key={shown} type="button" className={`square ${(shown + (shown >> 3)) % 2 === 0 ? 'pale' : 'deep'} ${s.className ?? ''}`} data-at={at} aria-label={s.label}
            tabIndex={shown === focus ? 0 : -1} onClick={() => { setFocus(shown); onSquare(at); }}>{s.content}</button>
        );
      })}
    </div>
  );
}
