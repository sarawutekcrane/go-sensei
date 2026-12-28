import { isObject, shuffled, type Card, type CardGame, type Random } from '@go-sensei/cards';
import { think } from './bot.ts';
import { MOST, against, evaluate, isPok, type Value } from './evaluate.ts';

export { KINDS, MOST, against, evaluate, isPok, type Kind, type Value } from './evaluate.ts';

export interface Options {
  /** Chips everyone starts with. They are play points without any value. */
  stack: number;
  /** Whether a player may fill up to the starting chips again, free of charge, between rounds. */
  refill: boolean;
  /** The least and the most chips a player may put in for a round. Equal for a table where everyone puts in the same. */
  min: number;
  max: number;
  /** How many rounds a match has, or null to go on until the table is closed. */
  rounds: number | null;
  /** The seat of the first dealer, or null for a random one. */
  dealer: number | null;
  /** Whether the next player becomes the dealer after each round. */
  rotate: boolean;
  /** Which way cards are dealt and players take their turns. */
  clockwise: boolean;
}

export interface Player {
  seat: number;
  /** Chips before the round. */
  before: number;
  /** The confirmed amount; null until then, and always null for the dealer. */
  amount: number | null;
  cards: readonly Card[];
  /** Which of the cards still lie face down before their owner. Tables from before 28 December 2026 do not have it. */
  down?: readonly number[];
  /** Everyone may see the cards. */
  open: boolean;
  did: 'draw' | 'stay' | 'pok' | null;
}

/** How the round ended for one player. For the dealer `times` is 0 and `change` what is left after paying everyone. */
export interface Outcome { seat: number; times: number; change: number }

export interface Hand {
  options: Options;
  /** Counts the rounds of this match, from 1. */
  round: number;
  dealer: number;
  /** In the order of dealing and playing; the dealer is last. */
  players: readonly Player[];
  /** The next card is last. */
  deck: readonly Card[];
  /** Putting in chips comes before any card is dealt. Then everyone turns up their own two cards, all at the same time, before anything else happens. */
  phase: 'amounts' | 'open' | 'play';
  turn: number | null;
  result: readonly Outcome[] | null;
}

export type Action =
  | { type: 'amount'; amount: number }
  /** Turns up own cards, by their places in the hand. Nobody else sees them by that. */
  | { type: 'open'; cards: readonly number[] }
  | { type: 'draw' }
  | { type: 'stay' }
  /** The dealer turns up other hands before their own choice. Nothing is settled by that. */
  | { type: 'reveal'; seats: readonly number[] };

export interface PlayerView {
  seat: number;
  before: number;
  amount: number | null;
  /** How many cards they have, and how many of those their owner has not turned up yet. */
  count: number;
  down: number;
  /** The cards, if this seat may see them. An own card that still lies face down is null: not even its owner is told what it is. */
  cards: readonly (Card | null)[] | null;
  value: Value | null;
  did: Player['did'];
}
export interface Legal {
  amount: { min: number; max: number } | null;
  /** Own cards that can be turned up now. */
  open: readonly number[];
  /** Drawing and staying are always allowed together. */
  draw: boolean;
  /** Seats whose hands the dealer may still turn up. */
  reveal: readonly number[];
}
export interface View {
  options: Options;
  you: number | null;
  round: number;
  dealer: number;
  phase: Hand['phase'];
  players: readonly PlayerView[];
  /** Null while everyone turns up cards. */
  turn: number | null;
  legal: Legal | null;
  result: Hand['result'];
}

type Seated = readonly { seat: number; score: number }[];
const SEATS = 8;

/** Seats in the direction of play, starting after this one; the one in it comes last. */
function round(seats: Seated, from: number, clockwise: boolean) {
  const steps = (seat: number) => (((clockwise ? seat - from : from - seat) % SEATS) + SEATS) % SEATS || SEATS;
  return [...seats].sort((a, b) => steps(a.seat) - steps(b.seat));
}

/** A dealer must be able to pay the highest deng to everyone. */
export const canDeal = (score: number, others: number, options: Pick<Options, 'min'>) => score >= MOST * options.min * others;

/** The next dealer, or null if nobody has enough chips. Someone who cannot pay is passed over, unless the host named them. */
export function dealerOf(options: Options, seats: Seated, last: Pick<Hand, 'dealer'> | null, random: Random, named?: number): number | null {
  const able = seats.filter((s) => canDeal(s.score, seats.length - 1, options));
  if (named !== undefined) return able.some((s) => s.seat === named) ? named : null;
  if (able.length === 0) return null;
  const wanted = last ? last.dealer : options.dealer;
  if (wanted === null) return able[random(able.length)]!.seat;
  if (!(last && options.rotate) && able.some((s) => s.seat === wanted)) return wanted;
  return round(able, wanted, options.clockwise)[0]!.seat;
}

const at = (h: Hand, seat: number) => h.players.find((p) => p.seat === seat);
const others = (h: Hand) => h.players.slice(0, -1);
const down = (p: Player) => p.down ?? [];

/** What this player may put in: they must be able to pay the highest deng, and so must the dealer for everyone, with at least the minimum kept for those still to choose. */
function range(h: Hand, p: Player): { min: number; max: number } {
  const { min, max } = h.options;
  const kept = others(h).reduce((sum, o) => sum + (o === p ? 0 : o.amount ?? min), 0);
  const dealer = Math.floor(h.players.at(-1)!.before / MOST) - kept;
  return { min, max: Math.min(max, Math.floor(p.before / MOST), dealer) };
}

export function legal(h: Hand, seat: number | null): Legal | null {
  const p = seat === null ? undefined : at(h, seat);
  if (!p || h.turn === null) return null;
  const none = { amount: null, open: down(p), draw: false, reveal: [] };
  if (h.phase === 'open') return down(p).length > 0 ? none : null;
  if (h.turn !== seat) return null;
  if (h.phase === 'amounts') return { ...none, amount: range(h, p) };
  if (down(p).length > 0) return none; // The drawn card.
  return { ...none, draw: true, reveal: seat === h.dealer ? others(h).filter((o) => !o.open).map((o) => o.seat) : [] };
}

/** Opens every hand and settles each player against the dealer's final cards, once. */
function finish(h: Hand): Hand {
  const dealer = evaluate(h.players.at(-1)!.cards);
  const result = others(h).map(({ seat, cards, amount }): Outcome => {
    const times = against(evaluate(cards), dealer);
    return { seat, times, change: amount! * times };
  });
  const paid = result.reduce((sum, r) => sum + r.change, 0);
  return { ...h, turn: null, players: h.players.map((p) => ({ ...p, open: true })), result: [...result, { seat: h.dealer, times: 0, change: paid === 0 ? 0 : -paid }] };
}

/** Two cards each, one at a time, the dealer last in both passes. */
function dealCards(h: Hand): Hand {
  const n = h.players.length;
  const top = (i: number) => h.deck[h.deck.length - 1 - i]!;
  const players = h.players.map((p, i): Player => {
    return { ...p, cards: [top(i), top(n + i)], down: [0, 1] };
  });
  return { ...h, phase: 'open', players, deck: h.deck.slice(0, -2 * n), turn: players[0]!.seat };
}

/** Once everyone has seen their own two cards, each Pok is shown. The dealer's ends the round, otherwise the first player decides. */
function begin(h: Hand): Hand {
  const next: Hand = { ...h, phase: 'play', players: h.players.map((p) => (isPok(p.cards) ? { ...p, open: true, did: 'pok' } : p)) };
  return next.players.at(-1)!.did === 'pok' ? finish(next) : pass(next);
}

/** Gives the turn to the next player who has something to decide. */
function pass(h: Hand): Hand {
  const next = h.players.find((p) => (h.phase === 'amounts' ? p.amount === null && p.seat !== h.dealer : h.phase === 'open' ? down(p).length > 0 : p.did === null || down(p).length > 0));
  if (next) return { ...h, turn: next.seat };
  return h.phase === 'amounts' ? dealCards(h) : h.phase === 'open' ? begin(h) : finish(h);
}

const change = (h: Hand, seat: number, part: Partial<Player>): Hand => ({ ...h, players: h.players.map((p) => (p.seat === seat ? { ...p, ...part } : p)) });

const whole = (n: unknown, least: number, most: number): n is number => Number.isInteger(n) && (n as number) >= least && (n as number) <= most;

/** The owner's rules 1.1. Decisions: docs/einsun/OWNER_DECISIONS.md, PD.1 to PD.64. */
export const pokdeng: CardGame<Hand, Options, Action, View> = {
  minSeats: 2,
  maxSeats: SEATS,
  usual: { stack: 1000, refill: true, min: 10, max: 10, rounds: null, dealer: null, rotate: true, clockwise: true },
  /** Someone who has to leave is played for by a computer player of this level. */
  substitute: 3,
  readOptions(v) {
    if (!isObject(v)) return null;
    const { stack, refill, min, max, rounds, dealer, rotate, clockwise } = v;
    if (!whole(stack, 1, 1_000_000) || !whole(min, 1, 100_000) || !whole(max, min, 100_000) || stack < min * MOST) return null;
    if ((rounds !== null && !whole(rounds, 1, 100)) || (dealer !== null && !whole(dealer, 0, SEATS - 1))) return null;
    if (typeof refill !== 'boolean' || typeof rotate !== 'boolean' || typeof clockwise !== 'boolean') return null;
    return { stack, refill, min, max, rounds, dealer, rotate, clockwise };
  },
  fits: (options, places) => canDeal(options.stack, places - 1, options),
  readAction(v) {
    if (!isObject(v)) return null;
    switch (v.type) {
      case 'draw': case 'stay': return { type: v.type };
      case 'open': return Array.isArray(v.cards) && v.cards.length > 0 && v.cards.length < 3 && v.cards.every((c: unknown) => whole(c, 0, 2)) && new Set(v.cards).size === v.cards.length ? { type: 'open', cards: v.cards as number[] } : null;
      case 'amount': return whole(v.amount, 1, 100_000) ? { type: 'amount', amount: v.amount } : null;
      case 'reveal': return Array.isArray(v.seats) && v.seats.length > 0 && v.seats.length < SEATS && v.seats.every((s: unknown) => whole(s, 0, SEATS - 1)) && new Set(v.seats).size === v.seats.length ? { type: 'reveal', seats: v.seats as number[] } : null;
      default: return null;
    }
  },
  start: (o) => o.stack,
  canPlay: (score, o) => score >= o.min * MOST,
  canStart: (seats, options, last, named) => dealerOf(options, seats, last, () => 0, named) !== null,
  namesDealer: true,
  refill: (score, o) => (o.refill && score < o.stack ? o.stack : null),
  finished: (_scores, options, hand) => options.rounds !== null && hand.round >= options.rounds,

  deal(options, seats, last, random, named) {
    const dealer = dealerOf(options, seats, last, random, named)!;
    const same = options.min === options.max;
    const players = round(seats, dealer, options.clockwise).map(({ seat, score }): Player => ({ seat, before: score, amount: same && seat !== dealer ? options.min : null, cards: [], open: false, did: null }));
    return pass({ options, round: (last?.round ?? 0) + 1, dealer, players, deck: shuffled(random), phase: 'amounts', turn: null, result: null });
  },
  turn: (h) => h.turn,
  together: (h) => (h.phase === 'open' && h.turn !== null ? h.players.filter((p) => down(p).length > 0).map((p) => ({ seat: p.seat, done: p.cards.length - down(p).length })) : null),
  /** A card can be turned up whatever the others have done in the meantime. */
  anytime: (action) => action.type === 'open',
  act(h, seat, action) {
    const can = legal(h, seat);
    if (!can) return null;
    switch (action.type) {
      case 'amount':
        return can.amount && action.amount >= can.amount.min && action.amount <= can.amount.max ? pass(change(h, seat, { amount: action.amount })) : null;
      case 'open':
        return action.cards.every((c) => can.open.includes(c)) ? pass(change(h, seat, { down: can.open.filter((c) => !action.cards.includes(c)) })) : null;
      case 'draw':
        return can.draw ? pass({ ...change(h, seat, { cards: [...at(h, seat)!.cards, h.deck.at(-1)!], down: [2], did: 'draw' }), deck: h.deck.slice(0, -1) }) : null;
      case 'stay':
        return can.draw ? pass(change(h, seat, { did: 'stay' })) : null;
      case 'reveal':
        return action.seats.every((s) => can.reveal.includes(s)) ? { ...h, players: h.players.map((p) => (action.seats.includes(p.seat) ? { ...p, open: true } : p)) } : null;
    }
  },
  basic(h, seat) {
    const closed = down(at(h, seat)!);
    return h.phase === 'amounts' ? { type: 'amount', amount: h.options.min } : closed.length > 0 ? { type: 'open', cards: closed } : { type: 'stay' };
  },
  view(h, seat) {
    return {
      options: h.options, you: seat, round: h.round, dealer: h.dealer, phase: h.phase, turn: h.phase === 'open' ? null : h.turn, result: h.result, legal: legal(h, seat),
      players: h.players.map((p) => {
        const { seat: s, before, amount, cards, open, did } = p;
        const closed = down(p);
        // What the dealer has turned up for everyone is seen by everyone; a hand's owner sees what they have turned up.
        const seen = (open || s === seat) && cards.length > 0;
        return { seat: s, before, amount, count: cards.length, down: closed.length, cards: seen ? cards.map((c, i) => (closed.includes(i) ? null : c)) : null, value: seen && closed.length === 0 ? evaluate(cards) : null, did };
      }),
    };
  },
  think,
  scores: (h) => h.players.map(({ seat, before }) => ({ seat, score: before + (h.result?.find((r) => r.seat === seat)?.change ?? 0) })),
  /** Pok Deng is never counted anywhere (PD.62, PD.63). */
  outcomes: () => [],
};
