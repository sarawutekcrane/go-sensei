import { rankOf, suitOf, type Card } from '@go-sensei/cards';

/** The two of clubs and the queen of spades, the "speto" cards. */
export const SPETO: readonly Card[] = [0, 3 * 13 + 10];
export const isSpeto = (c: Card) => SPETO.includes(c);

/** What a card is worth in the hand and, unless it is the head, on the table. */
export const worth = (c: Card): number => (isSpeto(c) ? 50 : rankOf(c) === 12 ? 15 : rankOf(c) >= 8 ? 10 : 5);
/** What it earns on the table. The head earns a fixed amount instead of its own worth. */
export const earns = (c: Card, head: Card): number => (c === head ? (isSpeto(c) ? 100 : 50) : worth(c));

export type Fault = 'dummy' | 'full-set' | 'head' | 'foolish' | 'speto';
export type Kind = 'set' | 'run';
export interface Group {
  owner: number;
  kind: Kind;
  /** A run is in order. `by` is the seat that laid the card, and gets its points. */
  cards: readonly { card: Card; by: number }[];
}

/** Whether these cards make a new group: 3 or 4 of one rank, or 3 and more of one suit in a row with the ace on top. */
export function kindOf(cards: readonly Card[]): Kind | null {
  if (cards.length < 3 || new Set(cards).size !== cards.length) return null;
  if (cards.every((c) => rankOf(c) === rankOf(cards[0]!))) return 'set';
  const sorted = [...cards].sort((a, b) => a - b);
  return sorted.every((c, i) => suitOf(c) === suitOf(sorted[0]!) && c === sorted[0]! + i) ? 'run' : null;
}

/** Whether a card may be laid onto a group. */
export function fits(g: Group, c: Card): boolean {
  const first = g.cards[0]!.card;
  if (g.kind === 'set') return g.cards.length < 4 && rankOf(c) === rankOf(first);
  return suitOf(c) === suitOf(first) && (c === first - 1 || c === g.cards.at(-1)!.card + 1);
}

/** All new groups that can be made of these cards. */
export function groupsIn(cards: readonly Card[]): Card[][] {
  const has = new Uint8Array(53);
  for (const c of cards) has[c] = 1;
  const out: Card[][] = [];
  for (let rank = 0; rank < 13; rank++) {
    const same: Card[] = [];
    for (let s = 0; s < 4; s++) if (has[rank + 13 * s]) same.push(rank + 13 * s);
    if (same.length === 3) out.push(same);
    if (same.length === 4) out.push(same, ...same.map((x) => same.filter((c) => c !== x)));
  }
  for (let s = 0; s < 4; s++) {
    for (let from = s * 13; from < s * 13 + 11; from++) {
      for (let to = from; to < s * 13 + 13 && has[to]; to++) if (to - from >= 2) out.push(Array.from({ length: to - from + 1 }, (_, i) => from + i));
    }
  }
  return out;
}

/** Cards of a hand that go together: as a new group, or onto the group with this index. */
export interface Piece { cards: readonly Card[]; onto: number | null }

/** Every new group and every way to add to a group on the table. Cards added to a run are listed from its end outwards. */
export function pieces(cards: readonly Card[], table: readonly Group[]): Piece[] {
  const has = new Set(cards);
  const out: Piece[] = groupsIn(cards).map((g) => ({ cards: g, onto: null }));
  table.forEach((g, onto) => {
    if (g.kind === 'set') {
      for (const c of cards) if (fits(g, c)) out.push({ cards: [c], onto });
      return;
    }
    for (const [start, step] of [[g.cards[0]!.card - 1, -1], [g.cards.at(-1)!.card + 1, 1]] as const) {
      const suit = suitOf(g.cards[0]!.card);
      const added: Card[] = [];
      for (let c = start; c >= 0 && suitOf(c) === suit && has.has(c); c += step) {
        added.push(c);
        out.push({ cards: [...added], onto });
      }
    }
  });
  return out;
}

const LOW = 26;
/** Sets of cards as two numbers of 26 bits. */
const bits = (cards: readonly Card[]): [number, number] => {
  let lo = 0;
  let hi = 0;
  for (const c of cards) {
    if (c < LOW) lo |= 1 << c;
    else hi |= 1 << (c - LOW);
  }
  return [lo, hi];
};
const lowest = (lo: number, hi: number): Card => (lo ? 31 - Math.clz32(lo & -lo) : LOW + 31 - Math.clz32(hi & -hi));

/** Pieces sorted by their lowest card, for the searches below: whichever piece takes the lowest card left starts with it. */
function byLowest(all: readonly Piece[]) {
  const out: { piece: Piece; lo: number; hi: number; worth: number }[][] = Array.from({ length: 52 }, () => []);
  for (const piece of all) {
    const [lo, hi] = bits(piece.cards);
    out[lowest(lo, hi)]!.push({ piece, lo, hi, worth: piece.cards.reduce((n, c) => n + worth(c), 0) });
  }
  return out;
}

/** Uses every card but `spare` of them, or gives null if that is impossible. */
function cover(cards: readonly Card[], table: readonly Group[], spare: number): Piece[] | null {
  const index = byLowest(pieces(cards, table));
  const failed = new Set<number>();
  const chosen: Piece[] = [];
  const search = (lo: number, hi: number, left: number): boolean => {
    if (!lo && !hi) return true;
    const key = (hi * 2 ** LOW + lo) * 2 + left;
    if (failed.has(key)) return false;
    const c = lowest(lo, hi);
    for (const p of index[c]!) {
      if ((p.lo & lo) !== p.lo || (p.hi & hi) !== p.hi) continue;
      chosen.push(p.piece);
      if (search(lo & ~p.lo, hi & ~p.hi, left)) return true;
      chosen.pop();
    }
    if (left > 0 && (c < LOW ? search(lo & ~(1 << c), hi, left - 1) : search(lo, hi & ~(1 << (c - LOW)), left - 1))) return true;
    failed.add(key);
    return false;
  };
  const [lo, hi] = bits(cards);
  return search(lo, hi, spare) ? chosen : null;
}

/** Ways to go out: each card that can stay behind face down, with a use for every other card. */
export interface Knock { down: Card; use: readonly Piece[] }
export function knocks(cards: readonly Card[], table: readonly Group[], /** Whether a group of one's own is still needed. */ own: boolean): Knock[] {
  if (cover(cards, table, 1) === null) return [];
  return cards.flatMap((down) => {
    const rest = cards.filter((c) => c !== down);
    const use = cover(rest, table, 0);
    if (!use) return [];
    if (!own || use.some((p) => p.onto === null)) return [{ down, use }];
    // The first solution only adds to other groups; look for one that starts with a new group.
    for (const g of groupsIn(rest)) {
      const others = cover(rest.filter((c) => !g.includes(c)), table, 0);
      if (others) return [{ down, use: [{ cards: g, onto: null }, ...others] }];
    }
    return [];
  });
}

/** The most valuable cards that can be laid at once, leaving at least one. */
export function bestLay(cards: readonly Card[], table: readonly Group[]): { use: Piece[]; worth: number } {
  const index = byLowest(pieces(cards, table));
  const seen = new Map<number, { use: Piece[]; worth: number }>();
  const none = { use: [], worth: 0 };
  const search = (lo: number, hi: number): { use: Piece[]; worth: number } => {
    if (!lo && !hi) return none;
    const key = hi * 2 ** LOW + lo;
    const known = seen.get(key);
    if (known) return known;
    const c = lowest(lo, hi);
    let best = c < LOW ? search(lo & ~(1 << c), hi) : search(lo, hi & ~(1 << (c - LOW)));
    for (const p of index[c]!) {
      if ((p.lo & lo) !== p.lo || (p.hi & hi) !== p.hi) continue;
      const rest = search(lo & ~p.lo, hi & ~p.hi);
      if (rest.worth + p.worth > best.worth) best = { use: [p.piece, ...rest.use], worth: rest.worth + p.worth };
    }
    seen.set(key, best);
    return best;
  };
  const [lo, hi] = bits(cards);
  return search(lo, hi);
}

/** What a way to go out earns for cards of this player, `laid` being those already on the table. Dark knocks double all ways alike. */
export function knockPoints({ down, use, take }: Knock & { take?: { group: readonly Card[] } }, laid: readonly Card[], head: Card): number {
  const cards = [...laid, ...use.flatMap((p) => p.cards), ...(take?.group ?? [])];
  const color = cards.every((c) => suitOf(c) === suitOf(cards[0]!));
  return (cards.reduce((n, c) => n + earns(c, head), 0) + 50 + (isSpeto(down) ? 50 : 0)) * (color ? 2 : 1);
}
/** Cards a player has on the table, also on groups of others. */
export const laidBy = (groups: readonly Group[], seat: number): Card[] => groups.flatMap((g) => g.cards.filter((c) => c.by === seat).map((c) => c.card));

export const without = (cards: readonly Card[], gone: readonly Card[]) => cards.filter((c) => !gone.includes(c));

/** Groups that taking this discard allows: with it and at least one card held before, and with one card left over. */
export function takes(hand: readonly Card[], pile: readonly Card[], card: Card): Card[][] {
  const taken = pile.slice(pile.indexOf(card));
  return groupsIn([...hand, ...taken]).filter((g) => g.includes(card) && g.some((c) => hand.includes(c)) && g.length < hand.length + taken.length);
}

/** Every way to use the last chance: take a discard, lay everything and keep one card. */
export function lastKnocks(hand: readonly Card[], pile: readonly Card[], groups: readonly Group[]): (Knock & { take: { card: Card; group: readonly Card[] } })[] {
  return pile.flatMap((card, i) => takes(hand, pile, card).flatMap((group) => {
    const rest = without([...hand, ...pile.slice(i)], group);
    return knocks(rest, [...groups, own(group, -1)], false).map((k) => ({ ...k, take: { card, group } }));
  }));
}
/** A new group of one player. */
export const own = (cards: readonly Card[], by: number): Group => {
  const kind = kindOf(cards)!;
  return { owner: by, kind, cards: [...cards].sort((a, b) => a - b).map((card) => ({ card, by })) };
};

/** The public penalty for throwing this card now, if any. */
export function faultOf(card: Card, pile: readonly Card[], groups: readonly Group[]): Fault | null {
  if (groupsIn([...pile, card]).some((g) => g.includes(card))) return 'full-set';
  return groups.some((g) => fits(g, card)) ? 'dummy' : null;
}
