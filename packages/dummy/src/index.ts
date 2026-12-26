import { isObject, shuffled, suitOf, type Card, type CardGame } from '@go-sensei/cards';
import { think } from './bot.ts';
import { earns, faultOf, fits, isSpeto, kindOf, laidBy, lastKnocks, own, takes, without, worth, type Fault, type Group, type Piece } from './groups.ts';

export { bestLay, earns, faultOf, fits, isSpeto, kindOf, knockPoints, knocks, laidBy, lastKnocks, takes, worth, type Fault, type Group, type Knock, type Piece } from './groups.ts';

export interface Options {
  /** One round, rounds until someone has the target, or rounds until the host closes the table. */
  mode: 'single' | 'target' | 'open';
  target: number;
}

/** Faults of a discard, the gravest last. */
const ORDER: readonly Fault[] = ['dummy', 'full-set', 'head', 'foolish'];
/** A penalty of 50 points, always for one card. */
export interface Penalty { seat: number; kind: Fault; card: Card }

export interface Player {
  seat: number;
  cards: readonly Card[];
  /** Has laid a group after taking a discard. */
  born: boolean;
  /** Points before this round. */
  before: number;
  /** Cards taken from the discards and still in the hand; everyone saw them. */
  seen: readonly Card[];
}

export type KnockKind = 'plain' | 'dark' | 'color' | 'dark-color';
/** One player's account of the round. */
export interface Account {
  seat: number;
  /** Points of cards on the table without what the head and a face-down speto add. */
  laid: number;
  head: number;
  down: number;
  bonus: number;
  times: number;
  /** Points left in the hand, and 2 if they count twice. */
  loss: number;
  lossTimes: number;
  penalties: readonly Penalty[];
  net: number;
  total: number;
}
export interface Result {
  knocker: number | null;
  kind: KnockKind | null;
  down: Card | null;
  accounts: readonly Account[];
  winners: readonly number[];
}

export interface Hand {
  options: Options;
  /** The next card is last. */
  stock: readonly Card[];
  /** Discards from the oldest to the newest. */
  pile: readonly Card[];
  head: Card;
  dealer: number;
  /** In the order of play. */
  players: readonly Player[];
  groups: readonly Group[];
  turn: number | null;
  /** To draw or take; to lay, discard or knock; or the last chance, which allows only taking and knocking at once. */
  phase: 'draw' | 'play' | 'last';
  /** The dealer's first turn, which starts with the stock. */
  opening: boolean;
  /** Whether the player to move was born before this turn. */
  bornBefore: boolean;
  /** Cards laid in this turn. */
  used: readonly Card[];
  /** The latest discard while the next player can still make it worse, with the penalty it has so far. */
  thrown: { seat: number; card: Card; kind: Fault | null } | null;
  penalties: readonly Penalty[];
  /** Who took the last card from the stock so far. */
  drawer: number;
  result: Result | null;
}

export type Action =
  | { type: 'draw' }
  /** Takes this discard and all newer ones, and lays the group at once. */
  | { type: 'take'; card: Card; group: readonly Card[] }
  | { type: 'meld'; cards: readonly Card[] }
  | { type: 'lay'; card: Card; onto: number }
  | { type: 'discard'; card: Card }
  /** Lays everything but one card. On the last chance it takes a discard first. */
  | { type: 'knock'; down: Card; use: readonly Piece[]; take?: { card: Card; group: readonly Card[] } | undefined }
  /** Lets the last chance go. */
  | { type: 'pass' };

export interface PlayerView { seat: number; count: number; born: boolean; before: number; seen: readonly Card[]; cards: readonly Card[] | null }
export interface View extends Omit<Hand, 'stock' | 'players'> {
  you: number | null;
  stock: number;
  players: readonly PlayerView[];
}

const DEALT: Record<number, number> = { 2: 11, 3: 9, 4: 7 };
const at = (h: Hand, seat: number) => h.players.find((p) => p.seat === seat)!;
const next = (h: Hand, seat: number) => h.players[(h.players.findIndex((p) => p.seat === seat) + 1) % h.players.length]!.seat;
const change = (h: Hand, seat: number, c: Partial<Player>): Hand => ({ ...h, players: h.players.map((p) => (p.seat === seat ? { ...p, ...c } : p)) });

const worse = (h: Hand, kind: Fault): Hand => (h.thrown && (h.thrown.kind === null || ORDER.indexOf(kind) > ORDER.indexOf(h.thrown.kind)) ? { ...h, thrown: { ...h.thrown, kind } } : h);

/** Lays a new group from the hand. */
function meld(h: Hand, seat: number, cards: readonly Card[]): Hand | null {
  const p = at(h, seat);
  if (!cards.every((c) => p.cards.includes(c)) || kindOf(cards) === null) return null;
  const out = change({ ...h, groups: [...h.groups, own(cards, seat)], used: [...h.used, ...cards] }, seat, { cards: without(p.cards, cards), seen: without(p.seen, cards) });
  return h.thrown && cards.includes(h.thrown.card) && cards.includes(h.head) ? worse(out, 'head') : out;
}

/** Adds one card to a group on the table. */
function lay(h: Hand, seat: number, card: Card, onto: number): Hand | null {
  const p = at(h, seat);
  const g = h.groups[onto];
  if (!g || !p.cards.includes(card) || !fits(g, card)) return null;
  const added = { card, by: seat };
  const cards = g.kind === 'run' && card < g.cards[0]!.card ? [added, ...g.cards] : [...g.cards, added];
  return change({
    ...h, groups: h.groups.map((x) => (x === g ? { ...g, cards } : x)), used: [...h.used, card],
    penalties: isSpeto(card) && g.owner !== seat ? [...h.penalties, { seat: g.owner, kind: 'speto', card }] : h.penalties,
  }, seat, { cards: without(p.cards, [card]), seen: without(p.seen, [card]) });
}

function take(h: Hand, seat: number, card: Card, group: readonly Card[]): Hand | null {
  const p = at(h, seat);
  const i = h.pile.indexOf(card);
  if (i < 0 || !takes(p.cards, h.pile, card).some((g) => g.length === group.length && g.every((c) => group.includes(c)))) return null;
  const taken = h.pile.slice(i);
  const got = change({ ...h, pile: h.pile.slice(0, i), phase: 'play', opening: false }, seat, { cards: [...p.cards, ...taken], seen: [...p.seen, ...taken], born: true });
  return meld(got, seat, group);
}

function knock(h: Hand, seat: number, down: Card, use: readonly Piece[]): Hand | null {
  let now: Hand | null = h;
  for (const { cards, onto } of use) {
    if (onto === null) now = now && meld(now, seat, cards);
    else for (const c of cards) now = now && lay(now, seat, c, onto);
  }
  if (!now) return null;
  const left = at(now, seat).cards;
  if (left.length !== 1 || left[0] !== down || !now.groups.some((g) => g.owner === seat)) return null;
  return settle(h.thrown && now.used.includes(h.thrown.card) ? worse(now, 'foolish') : now, seat, down);
}

/** Closes the account of the latest discard. */
const close = (h: Hand): Hand => ({ ...h, thrown: null, penalties: h.thrown?.kind ? [...h.penalties, { seat: h.thrown.seat, kind: h.thrown.kind, card: h.thrown.card }] : h.penalties });

function settle(from: Hand, knocker: number | null, down: Card | null): Hand {
  const h = close(from);
  let kind: KnockKind | null = null;
  if (knocker !== null) {
    const dark = !h.bornBefore;
    const color = new Set(laidBy(h.groups, knocker).map(suitOf)).size === 1;
    kind = dark && color ? 'dark-color' : dark ? 'dark' : color ? 'color' : 'plain';
  }
  const accounts = h.players.map((p): Account => {
    const cards = laidBy(h.groups, p.seat);
    const knocked = p.seat === knocker;
    const laid = cards.reduce((n, c) => n + worth(c), 0);
    const head = cards.includes(h.head) ? earns(h.head, h.head) - worth(h.head) : 0;
    const face = knocked && isSpeto(down!) ? 50 : 0;
    const bonus = knocked ? 50 : 0;
    const times = knocked ? { plain: 1, dark: 2, color: 2, 'dark-color': 4 }[kind!] : 1;
    const loss = knocked ? 0 : p.cards.reduce((n, c) => n + worth(c), 0);
    const lossTimes = !p.born && knocker !== null && !knocked ? 2 : 1;
    const penalties = h.penalties.filter((x) => x.seat === p.seat);
    const net = (laid + head + face + bonus) * times - loss * lossTimes - 50 * penalties.length;
    return { seat: p.seat, laid, head, down: face, bonus, times, loss, lossTimes, penalties, net, total: p.before + net };
  });
  const best = Math.max(...accounts.map((a) => a.net));
  return { ...h, turn: null, result: { knocker, kind, down, accounts, winners: knocker !== null ? [knocker] : accounts.filter((a) => a.net === best).map((a) => a.seat) } };
}

function discard(h: Hand, seat: number, card: Card): Hand | null {
  const p = at(h, seat);
  if (!p.cards.includes(card) || p.cards.length < 2) return null; // The last card can only go face down.
  const done = close(h);
  const following = next(h, seat);
  const out: Hand = change({
    ...done, pile: [...h.pile, card], thrown: { seat, card, kind: faultOf(card, h.pile, h.groups) },
    turn: following, phase: h.stock.length === 0 ? 'last' : 'draw', bornBefore: at(h, following).born, used: [],
  }, seat, { cards: without(p.cards, [card]), seen: without(p.seen, [card]) });
  return out.phase === 'last' && lastKnocks(at(out, following).cards, out.pile, out.groups).length === 0 ? settle(out, null, null) : out;
}

const isCard = (v: unknown): v is Card => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 52;
const isCards = (v: unknown): v is Card[] => Array.isArray(v) && v.length > 0 && v.length <= 13 && v.every(isCard);
const isPlace = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 52;

function readAction(v: unknown): Action | null {
  if (!isObject(v)) return null;
  const { type, card, cards, group, onto, down, use, take: taking } = v;
  switch (type) {
    case 'draw': case 'pass': return { type };
    case 'take': return isCard(card) && isCards(group) ? { type, card, group } : null;
    case 'meld': return isCards(cards) ? { type, cards } : null;
    case 'lay': return isCard(card) && isPlace(onto) ? { type, card, onto } : null;
    case 'discard': return isCard(card) ? { type, card } : null;
    case 'knock': {
      if (!isCard(down) || !Array.isArray(use) || use.length > 20) return null;
      const all: Piece[] = [];
      for (const p of use as unknown[]) {
        if (!isObject(p) || !isCards(p.cards) || (p.onto !== null && !isPlace(p.onto))) return null;
        all.push({ cards: p.cards, onto: p.onto });
      }
      if (taking === undefined) return { type, down, use: all };
      return isObject(taking) && isCard(taking.card) && isCards(taking.group) ? { type, down, use: all, take: { card: taking.card, group: taking.group } } : null;
    }
    default: return null;
  }
}

/** EinsUn Thai Dummy Rules 1.0, as the owner approved them: docs/einsun/GAME_RULES.md, section 7. */
export const dummy: CardGame<Hand, Options, Action, View> = {
  minSeats: 2,
  maxSeats: 4,
  pause: 15_000,
  readOptions(v) {
    if (!isObject(v)) return null;
    const { mode, target } = v;
    return (mode === 'single' || mode === 'target' || mode === 'open') && Number.isInteger(target) && (target as number) >= 50 && (target as number) <= 10_000 ? { mode, target: target as number } : null;
  },
  readAction,
  start: () => 0,
  canPlay: () => true,
  finished(scores, { mode, target }) {
    if (mode !== 'target') return mode === 'single';
    const best = Math.max(...scores);
    return best >= target && scores.filter((s) => s === best).length === 1;
  },

  deal(options, seats, last, random) {
    const order = [...seats].sort((a, b) => a.seat - b.seat);
    // The knocker deals next; without a knock it is whoever follows the last one to draw. An empty chair passes it on.
    const wanted = last && (last.result!.knocker ?? next(last, last.drawer));
    const dealer = wanted === null ? order[random(order.length)]!.seat : (order.find((s) => s.seat >= wanted) ?? order[0]!).seat;
    const deck = shuffled(random);
    const count = DEALT[order.length]!;
    const players = order.map((s, i): Player => ({ seat: s.seat, cards: deck.slice(i * count, (i + 1) * count), born: false, before: s.score, seen: [] }));
    const rest = deck.slice(order.length * count);
    const head = rest.pop()!;
    return { options, stock: rest, pile: [head], head, dealer, players, groups: [], turn: dealer, phase: 'draw', opening: true, bornBefore: false, used: [], thrown: null, penalties: [], drawer: dealer, result: null };
  },
  turn: (h) => h.turn,
  act(h, seat, action) {
    if (h.turn !== seat) return null;
    const p = at(h, seat);
    if (action.type === 'draw') {
      if (h.phase !== 'draw') return null;
      return change({ ...h, stock: h.stock.slice(0, -1), phase: 'play', opening: false, drawer: seat }, seat, { cards: [...p.cards, h.stock.at(-1)!] });
    }
    if (action.type === 'take') return h.phase === 'draw' && !h.opening ? take(h, seat, action.card, action.group) : null;
    if (h.phase === 'last') {
      if (action.type === 'pass') return settle(h, null, null);
      if (action.type !== 'knock' || !action.take) return null;
      const taken = take(h, seat, action.take.card, action.take.group);
      return taken && knock(taken, seat, action.down, action.use);
    }
    if (h.phase !== 'play') return null;
    switch (action.type) {
      case 'meld': return p.born && p.cards.length > action.cards.length ? meld(h, seat, action.cards) : null;
      case 'lay': return p.born && p.cards.length > 1 ? lay(h, seat, action.card, action.onto) : null;
      case 'discard': return discard(h, seat, action.card);
      case 'knock': return action.take ? null : knock(h, seat, action.down, action.use);
      default: return null;
    }
  },
  basic(h, seat) {
    if (h.phase === 'last') return { type: 'pass' };
    if (h.phase === 'draw') return { type: 'draw' };
    const { cards } = at(h, seat);
    if (cards.length === 1) return { type: 'knock', down: cards[0]!, use: [] };
    // The dearest card that costs no penalty; otherwise the dearest.
    const free = cards.filter((c) => faultOf(c, h.pile, h.groups) === null && !isSpeto(c));
    return { type: 'discard', card: (free.length > 0 ? free : cards).reduce((a, b) => (worth(b) > worth(a) ? b : a)) };
  },
  view(h, seat) {
    const { stock, players, ...open } = h;
    return {
      ...open, you: seat, stock: stock.length,
      players: players.map((p) => ({ seat: p.seat, count: p.cards.length, born: p.born, before: p.before, seen: p.seen, cards: p.seat === seat || h.result ? p.cards : null })),
    };
  },
  think,
  outcomes: (h) => h.result!.accounts.map(({ seat, net }) => {
    const { winners } = h.result!;
    return { seat, won: !winners.includes(seat) ? false : winners.length > 1 ? null : true, gain: net };
  }),
  usual: { mode: 'target', target: 500 },
  scores: (h) => h.players.map((p) => ({ seat: p.seat, score: h.result?.accounts.find((a) => a.seat === p.seat)!.total ?? p.before })),
};
