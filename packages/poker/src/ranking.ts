import { rankOf, suitOf, type Card } from '@go-sensei/cards';

/** From high card to straight flush, in the order of their strength. */
export const CATEGORIES = ['high', 'pair', 'two-pair', 'three', 'straight', 'flush', 'full-house', 'four', 'straight-flush'] as const;
export type Category = (typeof CATEGORIES)[number];
export const categoryOf = (score: number): Category => CATEGORIES[score >> 20]!;

/** The highest card of a straight in a set of ranks, or -1. An ace also counts below a two. */
function straight(ranks: number): number {
  const run = (ranks << 1) | ((ranks >> 12) & 1);
  const five = run & (run >> 1) & (run >> 2) & (run >> 3) & (run >> 4);
  return five === 0 ? -1 : 31 - Math.clz32(five) + 3;
}

/** The strength of the best five of up to seven cards: a larger number wins, equal numbers split. Suits never decide. */
export function score(cards: readonly Card[]): number {
  const count = new Uint8Array(13);
  const suits = [0, 0, 0, 0];
  const inSuit = [0, 0, 0, 0];
  let all = 0;
  for (const c of cards) {
    const r = rankOf(c);
    const s = suitOf(c);
    count[r]!++;
    all |= 1 << r;
    suits[s]! |= 1 << r;
    inSuit[s]!++;
  }
  const flush = inSuit.findIndex((n) => n >= 5);
  if (flush >= 0) {
    const top = straight(suits[flush]!);
    if (top >= 0) return (8 << 20) | (top << 16);
  }
  /** Five places of four bits each, from the most important rank down. */
  const value = (category: number, first: readonly number[], ranks = all) => {
    let left = ranks;
    for (const r of first) left &= ~(1 << r);
    const size = [5, 4, 3, 3, 0, 5, 2, 2][category]!;
    const order = [...first];
    for (let r = 12; r >= 0 && order.length < size; r--) if (left & (1 << r)) order.push(r);
    return order.reduce((v, r, i) => v | (r << (16 - 4 * i)), category << 20);
  };
  const of = (n: number) => {
    const out: number[] = [];
    for (let r = 12; r >= 0; r--) if (count[r] === n) out.push(r);
    return out;
  };
  const four = of(4)[0];
  if (four !== undefined) return value(7, [four]);
  const threes = of(3);
  const pairs = of(2);
  if (threes.length > 0 && threes.length + pairs.length > 1) return value(6, [threes[0]!, Math.max(threes[1] ?? -1, pairs[0] ?? -1)]);
  if (flush >= 0) return value(5, [], suits[flush]!);
  const top = straight(all);
  if (top >= 0) return (4 << 20) | (top << 16);
  if (threes.length > 0) return value(3, [threes[0]!]);
  if (pairs.length > 1) return value(2, [pairs[0]!, pairs[1]!]);
  return pairs.length === 1 ? value(1, [pairs[0]!]) : value(0, []);
}
