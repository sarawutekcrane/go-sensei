/** A card from 0 to 51: rank (0 is a two, 12 an ace) plus 13 times the suit (clubs, diamonds, hearts, spades). */
export type Card = number;
export const rankOf = (c: Card) => c % 13;
export const suitOf = (c: Card) => Math.floor(c / 13);
export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';
export const cardName = (c: Card) => RANKS[rankOf(c)]! + SUITS[suitOf(c)]!;
/** Reads a card such as "Qs". */
export const card = (name: string): Card => RANKS.indexOf(name[0]!) + 13 * SUITS.indexOf(name[1]!);
export const cards = (names: string): Card[] => names.split(' ').map(card);

/** A whole number from 0 up to, but not including, `below`. */
export type Random = (below: number) => number;

/** Numbers nobody can predict. Values that would favour some results are drawn again. */
export const secure: Random = (below) => {
  const word = new Uint32Array(1);
  const limit = 2 ** 32 - (2 ** 32 % below);
  do crypto.getRandomValues(word); while (word[0]! >= limit);
  return word[0]! % below;
};

export function shuffled(random: Random): Card[] {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = random(i + 1);
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }
  return deck;
}
