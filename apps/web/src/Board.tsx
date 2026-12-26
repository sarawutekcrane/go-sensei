import { useId, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { columnLabel, pointLabel, starPoints, type BoardSize, type Color, type Point } from '@go-sensei/rules';

interface Props {
  size: BoardSize;
  board: ArrayLike<number>;
  label: string;
  coordinates?: boolean;
  lastMove?: Point | null;
  /** Stone awaiting confirmation. */
  ghost?: (Point & { color: Color }) | null;
  owner?: readonly (Color | null)[];
  dead?: ReadonlySet<number>;
  seki?: ReadonlySet<number>;
  /** Points a lesson refers to. */
  marks?: readonly Point[];
  /** Moves the coach talks about, each with a letter. */
  labels?: readonly (Point & { text: string })[];
  onPoint?: (p: Point) => void;
}

/** One board cell is one SVG unit; intersections sit on integer coordinates. */
export function Board({ size, board, label, coordinates = true, lastMove, ghost, owner, dead, seki, marks, labels, onPoint }: Props) {
  const id = useId();
  const [cursor, setCursor] = useState<Point | null>(null);
  const pad = coordinates ? 1.05 : 0.6;
  const min = -pad;
  const span = size - 1 + pad * 2;

  const click = (e: MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * span + min);
    const y = Math.round(((e.clientY - r.top) / r.height) * span + min);
    setCursor(null);
    if (x >= 0 && y >= 0 && x < size && y < size) onPoint?.({ x, y });
  };

  const key = (e: KeyboardEvent) => {
    const at = cursor ?? { x: (size - 1) / 2, y: (size - 1) / 2 };
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (step) {
      const clamp = (n: number) => Math.max(0, Math.min(size - 1, n));
      setCursor(cursor ? { x: clamp(at.x + step[0]!), y: clamp(at.y + step[1]!) } : at);
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (cursor) onPoint?.(cursor);
    } else return;
    e.preventDefault();
  };

  const lines = Array.from({ length: size }, (_, i) => i);
  const end = size - 1;
  const stones = Array.from(board, (c, i) => ({ c, i, x: i % size, y: Math.floor(i / size) })).filter((s) => s.c !== 0);
  const markColor = (c: number) => (c === 1 ? 'var(--stone-white)' : 'var(--stone-black)');

  return (
    <svg
      className="board" viewBox={`${min} ${min} ${span} ${span}`} role={onPoint ? 'application' : 'img'}
      aria-label={cursor ? `${pointLabel(cursor, size)}. ${label}` : label} tabIndex={onPoint ? 0 : undefined}
      onClick={onPoint && click} onKeyDown={onPoint && key} onBlur={() => setCursor(null)} data-testid="board"
    >
      <defs>
        <radialGradient id={`${id}b`} cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="var(--stone-black-hi)" /><stop offset="0.6" stopColor="var(--stone-black)" />
        </radialGradient>
        <radialGradient id={`${id}w`} cx="0.35" cy="0.3" r="0.85">
          <stop offset="0.3" stopColor="var(--stone-white)" /><stop offset="1" stopColor="var(--stone-white-lo)" />
        </radialGradient>
      </defs>
      <rect x={min} y={min} width={span} height={span} fill="var(--board)" />
      <g stroke="var(--board-line)" strokeWidth="0.035" strokeLinecap="square">
        {lines.map((i) => <path key={i} d={`M0 ${i}H${end}M${i} 0V${end}`} />)}
        <rect width={end} height={end} fill="none" strokeWidth="0.07" />
      </g>
      {starPoints(size).map((p) => <circle key={`${p.x}-${p.y}`} cx={p.x} cy={p.y} r="0.1" fill="var(--board-line)" />)}
      {coordinates && (
        <g className="board-coords" aria-hidden="true">
          {lines.map((i) => (
            <g key={i}>
              <text x={i} y={-0.76}>{columnLabel(i)}</text><text x={i} y={end + 0.76}>{columnLabel(i)}</text>
              <text x={-0.76} y={i}>{size - i}</text><text x={end + 0.76} y={i}>{size - i}</text>
            </g>
          ))}
        </g>
      )}
      {stones.map(({ c, i, x, y }) => (
        <g key={i} opacity={dead?.has(i) ? 0.38 : 1} data-stone={`${c === 1 ? 'B' : 'W'}-${pointLabel({ x, y }, size)}`}>
          <circle cx={x + 0.03} cy={y + 0.06} r="0.47" fill="#000" opacity="0.28" />
          <circle cx={x} cy={y} r="0.47" fill={`url(#${id}${c === 1 ? 'b' : 'w'})`} stroke="var(--stone-edge)" strokeWidth="0.025" />
          {seki?.has(i) && <rect x={x - 0.17} y={y - 0.17} width="0.34" height="0.34" fill="none" stroke={markColor(c)} strokeWidth="0.08" />}
        </g>
      ))}
      {owner?.map((o, i) => {
        const x = i % size;
        const y = Math.floor(i / size);
        if (!o || (board[i] !== 0 && !dead?.has(i))) return null;
        return <rect key={i} x={x - 0.15} y={y - 0.15} width="0.3" height="0.3" fill={o === 'B' ? 'var(--stone-black)' : 'var(--stone-white)'} stroke="var(--stone-edge)" strokeWidth="0.03" />;
      })}
      {marks?.map((p) => <circle key={`m${p.x}-${p.y}`} cx={p.x} cy={p.y} r="0.24" fill="var(--accent-strong)" stroke="var(--stone-white)" strokeWidth="0.05" data-testid="mark" />)}
      {labels?.map((p) => (
        <g key={`l${p.x}-${p.y}`} data-testid="label" data-point={pointLabel(p, size)}>
          <circle cx={p.x} cy={p.y} r="0.42" fill="var(--accent-strong)" stroke="var(--board)" strokeWidth="0.06" />
          <text className="board-label" x={p.x} y={p.y + 0.02}>{p.text}</text>
        </g>
      ))}
      {lastMove && <circle cx={lastMove.x} cy={lastMove.y} r="0.21" fill="none" stroke={markColor(board[lastMove.y * size + lastMove.x]!)} strokeWidth="0.08" data-testid="last-move" />}
      {ghost && (
        <g data-testid="ghost">
          <path d={`M${ghost.x} 0V${end}M0 ${ghost.y}H${end}`} stroke="var(--accent-strong)" strokeWidth="0.07" />
          <circle cx={ghost.x} cy={ghost.y} r="0.47" fill={`url(#${id}${ghost.color === 'B' ? 'b' : 'w'})`} opacity="0.75" stroke="var(--accent-strong)" strokeWidth="0.09" />
        </g>
      )}
      {cursor && <rect x={cursor.x - 0.5} y={cursor.y - 0.5} width="1" height="1" fill="none" stroke="var(--accent-strong)" strokeWidth="0.09" />}
    </svg>
  );
}
