import { rankOf, suitOf, type Card } from '@go-sensei/cards';

/** Kinds of hands, the weakest first. */
export const KINDS = ['points', 'sian', 'straight', 'straight-flush', 'trips', 'pok8', 'pok9'] as const;
export type Kind = (typeof KINDS)[number];

export interface Value {
  kind: Kind;
  /** 0 to 9. */
  points: number;
  /** The deng: how many times the amount the winner gets. Only one multiplier ever counts. */
  times: 1 | 2 | 3 | 5;
  /** The higher number wins, and equal ones tie. The deng plays no part in it. */
  strength: number;
}

/** The most any hand pays. */
export const MOST = 5;

const ACE = 12;
/** An ace counts 1, a ten and every picture 0. */
const pointsOf = (c: Card) => (rankOf(c) === ACE ? 1 : rankOf(c) >= 8 ? 0 : rankOf(c) + 2);
const isPicture = (c: Card) => rankOf(c) >= 9 && rankOf(c) < ACE;

/** The highest rank of three cards in a row, or null. A-2-3 and Q-K-A are in a row, K-A-2 is not. */
function straightTop(cards: readonly Card[]): number | null {
  const [a, b, c] = cards.map(rankOf).sort((x, y) => x - y) as [number, number, number];
  if (b === a + 1 && c === b + 1) return c;
  return a === 0 && b === 1 && c === ACE ? 1 : null;
}

/** What two or three cards are worth. Two cards with 8 or 9 points are always a Pok, because nobody holds only two cards later than the deal unless they stayed. */
export function evaluate(cards: readonly Card[]): Value {
  const points = cards.reduce((sum, c) => sum + pointsOf(c), 0) % 10;
  const suited = cards.every((c) => suitOf(c) === suitOf(cards[0]!));
  const same = cards.every((c) => rankOf(c) === rankOf(cards[0]!));
  const value = (kind: Kind, times: Value['times'], tie = 0): Value => ({ kind, points, times, strength: KINDS.indexOf(kind) * 100 + tie });
  if (cards.length === 2) {
    const times = suited || same ? 2 : 1;
    return points >= 8 ? value(points === 9 ? 'pok9' : 'pok8', times) : value('points', times, points);
  }
  if (same) return value('trips', 5, rankOf(cards[0]!));
  const top = straightTop(cards);
  if (top !== null) return suited ? value('straight-flush', 5, top) : value('straight', 3, top);
  if (cards.every(isPicture)) return value('sian', 3);
  return value('points', suited ? 3 : 1, points);
}

export const isPok = (cards: readonly Card[]) => cards.length === 2 && evaluate(cards).kind !== 'points';

/** What a player wins from the dealer, as a multiple of the amount. Negative when the dealer wins, 0 for a tie. */
export function against(player: Value, dealer: Value): number {
  return player.strength > dealer.strength ? player.times : player.strength < dealer.strength ? -dealer.times : 0;
}
