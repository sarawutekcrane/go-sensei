import { BLACK, WHITE, EMPTY, type BoardSize, type Cell, type Color, type Point } from './types.ts';

export const cellOf = (c: Color): Cell => (c === 'B' ? BLACK : WHITE);
export const colorOf = (cell: number): Color | null => (cell === BLACK ? 'B' : cell === WHITE ? 'W' : null);
export const opponent = (c: Color): Color => (c === 'B' ? 'W' : 'B');

export function neighbors(i: number, size: number): number[] {
  const x = i % size;
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < size - 1) out.push(i + 1);
  if (i >= size) out.push(i - size);
  if (i < size * (size - 1)) out.push(i + size);
  return out;
}

export interface Chain { stones: number[]; liberties: Set<number> }

export function chainAt(board: Uint8Array, start: number, size: number): Chain {
  const color = board[start];
  const seen = new Set([start]);
  const stones = [start];
  const liberties = new Set<number>();
  for (let k = 0; k < stones.length; k++) {
    for (const n of neighbors(stones[k]!, size)) {
      if (board[n] === EMPTY) liberties.add(n);
      else if (board[n] === color && !seen.has(n)) {
        seen.add(n);
        stones.push(n);
      }
    }
  }
  return { stones, liberties };
}

export const positionKey = (board: Uint8Array): string => board.join('');

const COLUMNS = 'ABCDEFGHJKLMNOPQRST'; // human labels skip I

export const pointLabel = (p: Point, size: number): string => `${COLUMNS[p.x]}${size - p.y}`;
export const columnLabel = (x: number): string => COLUMNS[x]!;

export function parsePoint(label: string, size: number): Point | null {
  const m = /^([A-HJ-T])(\d{1,2})$/i.exec(label.trim());
  if (!m) return null;
  const x = COLUMNS.indexOf(m[1]!.toUpperCase());
  const y = size - Number(m[2]);
  return x < size && y >= 0 && y < size ? { x, y } : null;
}

export function starPoints(size: BoardSize): Point[] {
  const [lo, mid, hi] = size === 9 ? [2, 4, 6] : size === 13 ? [3, 6, 9] : [3, 9, 15];
  const corners = [{ x: hi, y: lo }, { x: lo, y: hi }, { x: hi, y: hi }, { x: lo, y: lo }];
  const center = { x: mid, y: mid };
  if (size !== 19) return [...corners, center];
  return [...corners, center, { x: lo, y: mid }, { x: hi, y: mid }, { x: mid, y: lo }, { x: mid, y: hi }];
}

export const maxHandicap = (size: BoardSize): number => (size === 19 ? 9 : 5);

/** Traditional fixed placement: corners first, then sides, centre only for odd counts from 5. */
export function handicapPoints(size: BoardSize, n: number): Point[] {
  if (n === 0) return [];
  if (!Number.isInteger(n) || n < 2 || n > maxHandicap(size)) throw new RangeError(`Unsupported handicap ${n} on ${size}x${size}`);
  const stars = starPoints(size);
  const corners = stars.slice(0, 4);
  if (n <= 4) return corners.slice(0, n);
  const sides = stars.slice(5);
  const out = [...corners, ...sides.slice(0, n >= 8 ? 4 : n >= 6 ? 2 : 0)];
  if (n % 2 === 1) out.push(stars[4]!);
  return out;
}
