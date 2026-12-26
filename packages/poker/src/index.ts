import { isObject, shuffled, type Card, type CardGame, type Random } from '@go-sensei/cards';
import { think } from './bot.ts';
import { categoryOf, score, type Category } from './ranking.ts';

export { CATEGORIES, categoryOf, score, type Category } from './ranking.ts';

export interface Options {
  /** Chips everyone starts with. They are play points without any value. */
  stack: number;
  small: number;
  big: number;
  /** Whether a player may fill up to the starting stack again, free of charge, between hands. */
  refill: boolean;
}

interface Player {
  seat: number;
  cards: readonly [Card, Card];
  stack: number;
  /** Chips put in during this betting round, and during the hand. */
  bet: number;
  total: number;
  folded: boolean;
  /** Whether they have acted in this round, and the highest bet at that time. */
  acted: boolean;
  faced: number;
  /** Their cards are open to everyone. */
  shown: boolean;
  /** What they did last in this round. */
  did: Action['type'] | 'small' | 'big' | null;
}

export interface Pot { amount: number; /** Seats that share it, with their part. */ shares: readonly { seat: number; amount: number }[] }

export interface Hand {
  options: Options;
  /** Cards still in the deck, the next one last. */
  deck: readonly Card[];
  board: readonly Card[];
  button: number;
  /** In order of their seats, which is the order of play. */
  players: readonly Player[];
  turn: number | null;
  /** The highest bet of this round, and the size of the last full raise. */
  bet: number;
  raise: number;
  /** Who bet or raised last in this round. */
  aggressor: number | null;
  /** Set when the hand is over. Chips that nobody called are given back and not counted here. */
  result: { pots: readonly Pot[]; won: readonly { seat: number; amount: number }[]; showdown: boolean } | null;
}

export type Action = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { /** To the given bet in this round. */ type: 'raise'; to: number };

export interface Legal {
  /** Chips needed to call; 0 means checking is possible. */
  call: number;
  /** Smallest and largest bet to raise to, or null if raising is not allowed. */
  raise: { min: number; max: number } | null;
}

export interface PlayerView {
  seat: number; stack: number; bet: number; total: number; folded: boolean; did: Player['did'];
  cards: readonly [Card, Card] | null;
  /** The best hand of open cards at the end. */
  category: Category | null;
}
export interface View {
  options: Options;
  you: number | null;
  board: readonly Card[];
  button: number;
  players: readonly PlayerView[];
  turn: number | null;
  /** All chips put in so far. */
  pot: number;
  bet: number;
  legal: Legal | null;
  /** The name of the own hand, from the flop on. */
  category: Category | null;
  result: Hand['result'];
}

const STREETS: Record<number, number> = { 0: 3, 3: 1, 4: 1 };
const at = (h: Hand, seat: number) => h.players.find((p) => p.seat === seat);
const alive = (h: Hand) => h.players.filter((p) => !p.folded);
/** Players clockwise from the seat after this one; the one in this seat comes last. */
function after(players: readonly Player[], seat: number): Player[] {
  const n = players.findIndex((p) => p.seat > seat);
  return n < 0 ? [...players] : [...players.slice(n), ...players.slice(0, n)];
}

/** Whether a player still has to do something in this round. */
function owes(h: Hand, p: Player): boolean {
  if (p.folded || p.stack === 0) return false;
  const others = alive(h).filter((o) => o !== p);
  // Against opponents who are all in, only their real bets have to be met.
  if (others.every((o) => o.stack === 0)) return p.bet < Math.max(...others.map((o) => o.bet));
  return p.bet < h.bet || !p.acted;
}

export function legal(h: Hand): Legal | null {
  const p = h.turn === null ? null : at(h, h.turn);
  if (!p) return null;
  const others = alive(h).filter((o) => o !== p);
  // A blind posted all in may be smaller than the bet it stands for.
  const target = others.every((o) => o.stack === 0) ? Math.max(...others.map((o) => o.bet)) : h.bet;
  const call = Math.min(p.stack, Math.max(0, target - p.bet));
  const most = p.bet + p.stack;
  // Short all-in raises allow another raise only once they add up to a full one.
  const reopened = !p.acted || h.bet - p.faced >= h.raise;
  const answer = others.some((o) => o.stack > 0);
  return { call, raise: most > h.bet && reopened && answer ? { min: Math.min(most, h.bet + h.raise), max: most } : null };
}

/** Everyone who put in the same amount shares a pot; folded chips stay in it. */
export function splitPots(players: readonly { seat: number; total: number; folded: boolean }[]): { amount: number; seats: number[] }[] {
  const pots: { amount: number; seats: number[] }[] = [];
  let below = 0;
  for (const level of [...new Set(players.map((p) => p.total))].sort((a, b) => a - b)) {
    if (level === 0) continue;
    const amount = players.reduce((sum, p) => sum + Math.max(0, Math.min(p.total, level) - below), 0);
    const seats = players.filter((p) => !p.folded && p.total >= level).map((p) => p.seat);
    const last = pots.at(-1);
    if (last && (seats.length === 0 || last.seats.length === seats.length)) last.amount += amount;
    else pots.push({ amount, seats });
    below = level;
  }
  return pots;
}

function finish(h: Hand): Hand {
  const left = alive(h);
  const showdown = left.length > 1;
  // Chips above what anyone else put in were never called and go straight back.
  const [most, second] = h.players.map((p) => p.total).sort((a, b) => b - a) as [number, number];
  const over = h.players.find((p) => p.total === most && most > second && !p.folded);
  const back = over ? { seat: over.seat, amount: most - second } : null;
  const pots = splitPots(h.players.map((p) => (p === over ? { ...p, total: second } : p)));
  const scores = new Map(showdown ? left.map((p) => [p.seat, score([...p.cards, ...h.board])]) : []);
  const order = after(h.players, h.button).map((p) => p.seat);
  const settled: Pot[] = pots.map(({ amount, seats }) => {
    const best = showdown ? Math.max(...seats.map((s) => scores.get(s)!)) : 0;
    const winners = order.filter((s) => seats.includes(s) && (!showdown || scores.get(s) === best));
    const part = Math.floor(amount / winners.length);
    // Chips that cannot be split go one each to the first winners after the button.
    return { amount, shares: winners.map((seat, i) => ({ seat, amount: part + (i < amount % winners.length ? 1 : 0) })) };
  });
  const won = new Map<number, number>();
  const pay = (seat: number, amount: number) => won.set(seat, (won.get(seat) ?? 0) + amount);
  for (const pot of settled) for (const s of pot.shares) pay(s.seat, s.amount);

  // Cards are shown in turn, starting with whoever bet last. A player who cannot win any more keeps theirs closed.
  const shown = new Set(h.players.filter((p) => p.shown).map((p) => p.seat));
  if (showdown) {
    const first = h.aggressor !== null && !at(h, h.aggressor)!.folded ? h.aggressor : null;
    const queue = after(h.players, first ?? h.button).filter((p) => !p.folded).map((p) => p.seat);
    if (first !== null) queue.unshift(queue.pop()!);
    for (const seat of queue) {
      const beaten = pots.filter((pot) => pot.seats.includes(seat)).every((pot) => pot.seats.some((s) => shown.has(s) && scores.get(s)! > scores.get(seat)!));
      if (!beaten) shown.add(seat);
    }
  }
  return {
    ...h, turn: null,
    players: h.players.map((p) => ({ ...p, stack: p.stack + (won.get(p.seat) ?? 0) + (back?.seat === p.seat ? back.amount : 0), shown: shown.has(p.seat) })),
    result: { pots: settled, won: [...won].map(([seat, amount]) => ({ seat, amount })), showdown },
  };
}

/** Finds who acts next, turning over cards as rounds end. `seat` acted last. */
function advance(h: Hand, seat: number): Hand {
  if (alive(h).length === 1) return finish(h);
  const next = after(h.players, seat).find((p) => owes(h, p));
  if (next) return { ...h, turn: next.seat };
  if (h.board.length === 5) return finish(h);
  const draw = STREETS[h.board.length]!;
  const open = alive(h).filter((p) => p.stack > 0).length < 2; // No more betting is possible, so the hands are turned up.
  const round: Hand = {
    ...h, deck: h.deck.slice(0, -draw), board: [...h.board, ...h.deck.slice(-draw).reverse()], bet: 0, raise: h.options.big, aggressor: null,
    players: h.players.map((p) => ({ ...p, bet: 0, acted: false, faced: 0, did: null, shown: p.shown || (open && !p.folded) })),
  };
  return advance(round, h.button);
}

const pay = (p: Player, chips: number): Player => ({ ...p, stack: p.stack - chips, bet: p.bet + chips, total: p.total + chips });

/** Rules and their sources: docs/RULES.md. */
export const poker: CardGame<Hand, Options, Action, View> = {
  minSeats: 2,
  maxSeats: 6,
  pause: 7_000,
  readOptions(v) {
    if (!isObject(v)) return null;
    const { stack, small, big, refill } = v;
    const chips = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 1_000_000;
    return chips(stack) && chips(small) && chips(big) && small <= big && stack >= big * 2 && typeof refill === 'boolean' ? { stack, small, big, refill } : null;
  },
  readAction(v) {
    if (!isObject(v)) return null;
    if (v.type === 'fold' || v.type === 'check' || v.type === 'call') return { type: v.type };
    return v.type === 'raise' && Number.isSafeInteger(v.to) && (v.to as number) > 0 ? { type: 'raise', to: v.to as number } : null;
  },
  start: (o) => o.stack,
  canPlay: (score) => score > 0,
  refill: (score, o) => (o.refill && score < o.stack ? o.stack : null),

  deal(options, seats, last, random: Random) {
    const order = [...seats].sort((a, b) => a.seat - b.seat);
    const button = last ? (order.find((s) => s.seat > last.button) ?? order[0]!).seat : order[random(order.length)]!.seat;
    const deck = shuffled(random);
    const blank = order.map((s): Player => ({ seat: s.seat, cards: [0, 0], stack: s.score, bet: 0, total: 0, folded: false, acted: false, faced: 0, shown: false, did: null }));
    const round = after(blank, button);
    // One card at a time, starting to the left of the button. With two players the button has the small blind.
    const cards = round.map((_, i) => [deck[51 - i]!, deck[51 - round.length - i]!] as const);
    const [small, big] = round.length === 2 ? [round[1]!, round[0]!] : [round[0]!, round[1]!];
    const players = blank.map((p) => {
      const dealt: Player = { ...p, cards: cards[round.indexOf(p)]! };
      if (p === small) return { ...pay(dealt, Math.min(p.stack, options.small)), did: 'small' as const };
      return p === big ? { ...pay(dealt, Math.min(p.stack, options.big)), did: 'big' as const } : dealt;
    });
    const hand: Hand = { options, deck: deck.slice(0, 52 - 2 * round.length), board: [], button, players, turn: null, bet: options.big, raise: options.big, aggressor: null, result: null };
    return advance(hand, big.seat);
  },
  turn: (h) => h.turn,
  act(h, seat, action) {
    const can = legal(h);
    if (!can || h.turn !== seat) return null;
    const p = at(h, seat)!;
    let next: Hand = h;
    let mine: Player = p;
    switch (action.type) {
      case 'fold':
        if (can.call === 0) return null; // Checking costs nothing.
        mine = { ...p, folded: true };
        break;
      case 'check':
        if (can.call > 0) return null;
        break;
      case 'call':
        if (can.call === 0) return null;
        mine = pay(p, can.call);
        break;
      case 'raise': {
        const { to } = action;
        if (!can.raise || to < can.raise.min || to > can.raise.max) return null;
        mine = pay(p, to - p.bet);
        next = { ...h, bet: to, raise: Math.max(h.raise, to - h.bet), aggressor: seat };
      }
    }
    mine = { ...mine, acted: true, faced: next.bet, did: action.type };
    return advance({ ...next, players: h.players.map((x) => (x === p ? mine : x)) }, seat);
  },
  basic: (h) => (legal(h)!.call === 0 ? { type: 'check' } : { type: 'fold' }),
  view(h, seat) {
    const me = seat === null ? undefined : at(h, seat);
    const name = (p: Player) => (h.board.length >= 3 ? categoryOf(score([...p.cards, ...h.board])) : null);
    return {
      options: h.options, you: seat, board: h.board, button: h.button, turn: h.turn, bet: h.bet, result: h.result,
      pot: h.players.reduce((sum, p) => sum + p.total, 0),
      players: h.players.map((p) => {
        const open = p.shown || p === me;
        return { seat: p.seat, stack: p.stack, bet: p.bet, total: p.total, folded: p.folded, did: p.did, cards: open ? p.cards : null, category: h.result?.showdown && p.shown ? name(p) : null };
      }),
      legal: seat !== null && h.turn === seat ? legal(h) : null,
      category: me ? name(me) : null,
    };
  },
  think,
  scores: (h) => h.players.map((p) => ({ seat: p.seat, score: p.stack })),
  /** A hand is won by whoever gains chips. Getting exactly the own chips back from a pot is neither. */
  outcomes(h) {
    const second = h.players.map((p) => p.total).sort((a, b) => b - a)[1]!;
    return h.players.map((p) => {
      const got = h.result!.won.find((w) => w.seat === p.seat)?.amount ?? 0;
      const gain = got - Math.min(p.total, second); // Chips that nobody called were never at risk.
      return { seat: p.seat, won: gain > 0 ? true : gain === 0 && got > 0 ? null : false, gain: gain / h.options.big };
    });
  },
  usual: { stack: 1000, small: 5, big: 10, refill: true },
};
