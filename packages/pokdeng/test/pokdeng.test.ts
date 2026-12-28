import { describe, expect, test } from 'vitest';
import { card, cards, newTable, tableRules, type Card, type Level, type Random, type Table } from '@go-sensei/cards';
import { against, canDeal, dealerOf, evaluate, legal, pokdeng, type Action, type Hand, type Options, type View } from '../src/index.ts';

/** The same numbers for the same seed. */
function seeded(seed: number): Random {
  let a = seed >>> 0;
  return (below) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * below);
  };
}
const value = (names: string) => evaluate(cards(names));
const options = (more: Partial<Options> = {}): Options => ({ ...pokdeng.usual, dealer: 0, rotate: false, ...more });
const seats = (n: number, score = 1000) => Array.from({ length: n }, (_, seat) => ({ seat, score }));

/** A round with chosen cards, in the order in which they are dealt. */
function dealt(names: string, players: number, more: Partial<Options> = {}, scores = seats(players)): Hand {
  const first = cards(names.replace(/ +/g, ' '));
  const deck = [...Array.from({ length: 52 }, (_, i) => i).filter((c) => !first.includes(c)), ...first.reverse()];
  // The shuffle swaps from the top down, so choosing where each card comes from gives any order.
  const now = Array.from({ length: 52 }, (_, i) => i);
  let i = 52;
  const random: Random = () => {
    i--;
    const j = now.indexOf(deck[i]!);
    [now[i], now[j]] = [now[j]!, now[i]!];
    return j;
  };
  return pokdeng.deal(options(more), scores, null, random);
}
const play = (h: Hand, ...actions: [number, Action][]) => actions.reduce((now, [seat, a]) => {
  const next = pokdeng.act(now, seat, a);
  expect(next, `${seat} ${JSON.stringify(a)}`).not.toBeNull();
  return next!;
}, h);
const draw = { type: 'draw' } as const;
const stay = { type: 'stay' } as const;
const reveal = (...s: number[]): Action => ({ type: 'reveal', seats: s });
const change = (h: Hand) => Object.fromEntries(h.result!.map((r) => [r.seat, r.change]));
const handOf = (h: Hand, seat: number) => h.players.find((p) => p.seat === seat)!;

describe('hands', () => {
  test('T03 points', () => {
    expect(value('7c 8d')).toMatchObject({ kind: 'points', points: 5, times: 1 });
    expect(value('Tc Jd')).toMatchObject({ kind: 'points', points: 0, times: 1 });
    expect(value('Ac 7d')).toMatchObject({ kind: 'pok8', points: 8, times: 1 });
  });
  test('T05 a suited nine pays double', () => expect(value('3h 6h')).toMatchObject({ kind: 'pok9', times: 2 }));
  test('T06 three in a row in mixed suits', () => expect(value('2c 3d 4h')).toMatchObject({ kind: 'straight', points: 9, times: 3 }));
  test('T07 Pok 8 beats three of a kind', () => {
    expect(value('4c 4d')).toMatchObject({ kind: 'pok8', times: 2 });
    expect(against(value('4c 4d'), value('Ac Ad Ah'))).toBe(2);
  });
  test('T08 a straight flush pays five times, and nothing is added', () => expect(value('5h 6h 7h')).toMatchObject({ kind: 'straight-flush', times: 5 }));
  test('T09 and T10 Sian loses to a straight and to three of a kind', () => {
    expect(against(value('Jc Qd Kh'), value('Js Qh Qc'))).toBe(3);
    expect(value('Js Qh Qc')).toMatchObject({ kind: 'sian', times: 3 });
    expect(against(value('Jc Jd Jh'), value('Js Qd Qc'))).toBe(5);
  });
  test('T11 and T12 the ace is high or low, never in the middle', () => {
    expect(value('Ac 2d 3h').kind).toBe('straight');
    expect(value('Qc Kd Ah').kind).toBe('straight');
    expect(value('Kc Ad 2h')).toMatchObject({ kind: 'points', points: 3, times: 1 });
    expect(against(value('Qc Kd Ah'), value('Js Qd Kc'))).toBe(3);
    expect(against(value('Ac 2d 3h'), value('2s 3d 4c'))).toBe(-3);
  });
  test('T13 aces are the highest three of a kind', () => expect(against(value('Ac Ad Ah'), value('Kc Kd Kh'))).toBe(5));
  test('T14 to T16 equal hands tie, whatever they pay', () => {
    expect(against(value('4c 5d'), value('4h 5h'))).toBe(0);
    expect(against(value('2c 5c'), value('3d 4h'))).toBe(0);
    expect(against(value('2c 5c'), value('2d 2h 3s'))).toBe(0);
    expect(against(value('Jc Jd Qh'), value('Ks Kd Qc'))).toBe(0);
    expect(against(value('5c 6d 7h'), value('5d 6h 7c'))).toBe(0);
  });
  test('deng of ordinary hands', () => {
    expect(value('5c 5d').times).toBe(2);
    expect(value('2c 5c').times).toBe(2);
    expect(value('2c 5c Kc')).toMatchObject({ kind: 'points', points: 7, times: 3 });
    expect(value('5c 5d 8h')).toMatchObject({ kind: 'points', points: 8, times: 1 }); // Three cards with 8 points are no Pok.
    expect(against(value('4c 4d'), value('2s 7d 9c'))).toBe(2);
  });
  test('every hand of three cards against a plain count of each kind', () => {
    const count: Record<string, number> = {};
    for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) {
      const { kind } = evaluate([a, b, c] as Card[]);
      count[kind] = (count[kind] ?? 0) + 1;
    }
    // 12 rows of three ranks; 13 ranks; 220 sets of three pictures without the 4 of one rank thrice and the 64 in a row.
    expect(count).toMatchObject({ 'straight-flush': 48, straight: 720, trips: 52, sian: 220 - 12 - 64 });
  });
});

describe('a round', () => {
  test('T01 two to eight seats and one dealer', () => {
    expect([pokdeng.minSeats, pokdeng.maxSeats]).toEqual([2, 8]);
    for (let n = 2; n <= 8; n++) expect(pokdeng.deal(options(), seats(n), null, seeded(n)).players.filter((p) => p.amount === null)).toHaveLength(1);
  });
  test('T02 the order of dealing and playing, both ways round, and 24 different cards', () => {
    for (const clockwise of [true, false]) {
      let h = dealt('2c 2d 3c 3d 4c 4h 5c Kc  3h 3s 2h 2s Kd Jc Qd Kh', 8, { dealer: 3, clockwise });
      const order = clockwise ? [4, 5, 6, 7, 0, 1, 2, 3] : [2, 1, 0, 7, 6, 5, 4, 3];
      expect(h.players.map((p) => p.seat)).toEqual(order);
      expect(h.players.map((p) => p.cards[0])).toEqual(cards('2c 2d 3c 3d 4c 4h 5c Kc'));
      const turns: number[] = [];
      while (h.turn !== null) {
        turns.push(h.turn);
        h = play(h, [h.turn, draw]);
      }
      expect(turns).toEqual(order);
      expect(new Set(h.players.flatMap((p) => p.cards)).size).toBe(24);
    }
  });
  test('T04 a dealer with a Pok ends the round at once', () => {
    const h = dealt('2c Kc 4h  3d 4s 5d', 3); // Seat 1: 5 points; seat 2: 4; the dealer: 4 and 5.
    expect(h.turn).toBeNull();
    expect(h.players.every((p) => p.open && p.cards.length === 2)).toBe(true);
    expect(change(h)).toEqual({ 1: -10, 2: -10, 0: 20 });
    expect(pokdeng.act(h, 1, draw)).toBeNull();
  });
  test('T05 and T22 a player with a Pok is shown at once and has no turn; other cards stay closed', () => {
    const h = dealt('3h 2c Kc  6h 3d 5d', 3);
    expect(h.turn).toBe(2);
    expect(pokdeng.act(h, 1, draw)).toBeNull();
    const seen = pokdeng.view(h, 2);
    expect(seen.players.map((p) => p.cards)).toEqual([cards('3h 6h'), cards('2c 3d'), null]);
    expect(seen.players[2]).toMatchObject({ count: 2, value: null });
    expect(JSON.stringify(seen)).not.toContain('deck');
    expect(pokdeng.view(h, null).players.map((p) => !!p.cards)).toEqual([true, false, false]);
    const end = play(h, [2, stay], [0, stay]);
    expect(change(end)).toEqual({ 1: 20, 2: 0, 0: -20 });
  });
  test('T17 the winner’s deng times the amount', () => {
    const h = play(dealt('5h 2c  6h 3c  7h', 2), [1, draw], [0, stay]);
    expect(change(h)).toEqual({ 1: 50, 0: -50 });
    expect(pokdeng.scores(h)).toEqual([{ seat: 1, score: 1050 }, { seat: 0, score: 950 }]);
  });
  test('T21 the dealer turns up chosen hands, nothing is settled, and one last hand counts against all', () => {
    // Seat 1: 6 points; seat 2: 3; seat 3: 7; the dealer: 5, then 8 with a three.
    const start = dealt('2c Kc 3d 2h  4d 3h 4s 3s  3c', 4);
    expect(pokdeng.act(start, 1, reveal(2))).toBeNull(); // Only the dealer may.
    const h = play(start, [1, stay], [2, stay], [3, stay]);
    expect(legal(h, 0)).toMatchObject({ draw: true, reveal: [1, 2, 3] });
    const looked = play(h, [0, reveal(1, 3)]);
    expect(looked.turn).toBe(0);
    expect(looked.result).toBeNull();
    for (const seat of [0, 1, 2, 3]) expect(pokdeng.view(looked, seat).players.filter((p) => p.cards).map((p) => p.seat).sort()).toEqual([...new Set([0, 1, 3, seat])].filter((s) => s !== 0 || seat === 0).sort());
    expect(pokdeng.act(looked, 0, reveal(1))).toBeNull(); // It is open already.
    expect(pokdeng.act(looked, 0, reveal(0))).toBeNull();
    const end = play(looked, [0, draw]);
    expect(evaluate(handOf(end, 0).cards)).toMatchObject({ points: 8 });
    expect(change(end)).toEqual({ 1: -10, 2: -10, 3: -10, 0: 30 });
    expect(pokdeng.act(end, 0, stay)).toBeNull();
  });
});

describe('chips', () => {
  test('T18 the dealer must cover five times every amount', () => {
    expect(canDeal(349, 7, { min: 10 })).toBe(false);
    expect(canDeal(350, 7, { min: 10 })).toBe(true);
    expect(dealerOf(options(), seats(8, 349), null, () => 0)).toBeNull();
    expect(pokdeng.canStart!(seats(8, 349), options(), null)).toBe(false);
    expect(pokdeng.canStart!(seats(8, 350), options(), null)).toBe(true);
    // A dealer who cannot pay is passed over for the next one in the direction of play.
    const poor = seats(8).map((s) => (s.seat === 0 ? { ...s, score: 349 } : s));
    expect(dealerOf(options(), poor, null, () => 0)).toBe(1);
    expect(dealerOf(options({ clockwise: false }), poor, { dealer: 0 }, () => 0)).toBe(7);
    expect(pokdeng.fits!(options({ stack: 349 }), 8)).toBe(false);
    expect(pokdeng.canPlay(49, options())).toBe(false);
  });
  test('T19 amounts of its own for each player never exceed what the dealer can pay', () => {
    const random = seeded(7);
    for (let i = 0; i < 300; i++) {
      const n = 2 + random(7);
      const scores = seats(n).map((s) => ({ ...s, score: 50 + random(1500) }));
      const o = options({ min: 10, max: 200, dealer: null });
      if (!pokdeng.canStart!(scores, o, null)) continue;
      let h = pokdeng.deal(o, scores, null, random);
      const limit = h.players.at(-1)!.before;
      while (h.phase === 'amounts') {
        expect(h.players.every((p) => p.cards.length === 0)).toBe(true);
        const { min, max } = legal(h, h.turn)!.amount!;
        expect(max).toBeGreaterThanOrEqual(min);
        expect(pokdeng.act(h, h.turn!, { type: 'amount', amount: max + 1 })).toBeNull();
        const other = h.players.find((p) => p.seat !== h.turn)!;
        expect(pokdeng.act(h, other.seat, { type: 'amount', amount: min })).toBeNull(); // One after the other.
        h = play(h, [h.turn!, { type: 'amount', amount: random(3) ? max : min }]);
        expect(5 * h.players.reduce((sum, p) => sum + (p.amount ?? 0), 0)).toBeLessThanOrEqual(limit);
      }
      while (h.turn !== null) h = play(h, [h.turn, random(2) ? draw : stay]);
      expect(pokdeng.scores(h).every((s) => s.score >= 0)).toBe(true);
      expect(pokdeng.scores(h).reduce((sum, s) => sum + s.score, 0)).toBe(scores.reduce((sum, s) => sum + s.score, 0));
    }
  });
  test('amounts cannot change once cards are dealt', () => {
    const h = dealt('2c 3c  2d Kc', 2, { min: 10, max: 50 });
    expect(h.phase).toBe('amounts');
    const after = play(h, [1, { type: 'amount', amount: 30 }]);
    expect(after.phase).toBe('play');
    expect(pokdeng.act(after, 1, { type: 'amount', amount: 40 })).toBeNull();
  });
});

describe('the dealer of the next round', () => {
  const next = (o: Partial<Options>, last: number, n = 4) => dealerOf(options(o), seats(n), { dealer: last }, () => 0);
  test('stays or moves on in the direction of play', () => {
    expect(next({}, 2)).toBe(2);
    expect(next({ rotate: true }, 3)).toBe(0);
    expect(next({ rotate: true, clockwise: false }, 0)).toBe(3);
  });
  test('T23 a fixed dealer who left is replaced', () => expect(dealerOf(options(), seats(4).slice(0, 2), { dealer: 2 }, () => 0)).toBe(0));
  test('the first one is chosen or drawn by lot', () => {
    expect(dealerOf(options({ dealer: 3 }), seats(4), null, () => 0)).toBe(3);
    expect(new Set(Array.from({ length: 60 }, (_, i) => dealerOf(options({ dealer: null }), seats(4), null, seeded(i)))).size).toBe(4);
  });
});

test('options from outside are checked', () => {
  const good = options();
  expect(pokdeng.readOptions(good)).toEqual(good);
  for (const bad of [{ stack: 49 }, { min: 0 }, { min: 20 }, { max: 1.5 }, { rounds: 0 }, { rounds: 101 }, { dealer: 8 }, { rotate: 'yes' }, { clockwise: undefined }, { min: 1e9, max: 1e9 }]) expect(pokdeng.readOptions({ ...good, ...bad }), JSON.stringify(bad)).toBeNull();
  for (const bad of [null, 5, { type: 'x' }, { type: 'amount', amount: -5 }, { type: 'amount', amount: 1.5 }, { type: 'reveal', seats: [] }, { type: 'reveal', seats: [1, 1] }, { type: 'reveal', seats: [9] }]) expect(pokdeng.readAction(bad)).toBeNull();
});

describe('at the table', () => {
  const rules = tableRules(pokdeng);
  type T = Table<Hand, Options>;
  const settings = { time: 30, grace: 60, speed: 'fast' } as const;
  let id = 0;
  const send = (t: T, seat: number, command: Parameters<typeof rules.handle>[4], now = 0, random = seeded(1)) => rules.handle(t, seat, `command-${id++}`, t.step, command, now, random);
  const ok = (...args: Parameters<typeof send>): T => {
    const { table, refused } = send(...args);
    expect(refused).toBeNull();
    return table;
  };
  function table(people: number, bots: readonly Level[], o: Partial<Options> = {}): T {
    let t = newTable<Hand, Options>(options(o), settings, people + bots.length);
    for (let i = 0; i < people; i++) t = rules.sit(t, `person-${i}`, `P${i}`)!.table;
    bots.forEach((level, i) => { t = ok(t, 0, { type: 'bot', seat: people + i, level }); });
    return t;
  }
  /** Lets time pass until the round is over. */
  function pass(t: T, random = seeded(5), now = 0): T {
    for (let i = 0; i < 100 && t.playing; i++) {
      now = Math.max(now, rules.due(t)!);
      t = rules.tick(t, now, random);
    }
    expect(t.playing).toBe(false);
    return t;
  }

  test('T23 out of time means staying, and someone who left is played for until the round ends', () => {
    let t = ok(table(3, []), 0, { type: 'start' }, 0, seeded(3));
    const first = t.hand!.turn!;
    t = rules.tick(t, rules.due(t)!, seeded(1));
    expect(handOf(t.hand!, first).did).toBe('stay');
    t = rules.setAway(t, 0, 31_000);
    t = rules.tick(t, 31_000 + 60_000 + 1, seeded(1));
    while (t.playing && !t.seats[0]!.leaving) t = rules.tick(t, rules.due(t)!, seeded(1));
    t = pass(t);
    expect(t.seats[0]).toBeNull(); // The dealer's chair is free now, and the next round has another dealer.
    t = ok(t, t.host, { type: 'start' });
    expect(t.hand!.dealer).toBe(1);
  });
  test('T20 and T27 free chips are no gain, a new person starts afresh, and a round is settled once', () => {
    let t = table(2, []);
    const { table: started } = send(t, 0, { type: 'start' }, 0, seeded(8));
    t = pass(started);
    const total = t.seats.map((s) => [s!.score, s!.net]);
    expect(total[0]![0]! - 1000).toBe(total[0]![1]);
    expect(rules.tick(t, 1e9, seeded(1))).toBe(t);
    expect(send(t, 1, { type: 'act', action: stay }).refused).toBe('not-now');
    const poor: T = { ...t, seats: t.seats.map((s, i) => (i === 1 ? { ...s!, score: 40, net: -960 } : s)) };
    const filled = ok(poor, 1, { type: 'refill' });
    expect(filled.seats[1]).toMatchObject({ score: 1000, net: -960 });
    const left = ok(filled, 1, { type: 'leave' });
    const back = rules.sit(left, 'person-1', 'P1')!.table;
    expect(back.seats[1]).toMatchObject({ score: 1000 });
    expect(rules.view(back, 0, 'X', () => true, 0).seats[1]!.net).toBe(0);
  });
  test('T24 rounds start by hand, and end after the number that was set', () => {
    let t = table(1, [1, 2], { rounds: 2, rotate: true });
    expect(rules.due(t)).toBeNull();
    t = pass(ok(t, 0, { type: 'start' }));
    expect(t.finished).toBe(false);
    expect(rules.due(t)).toBeNull();
    t = pass(ok(t, 0, { type: 'start' }));
    expect(t.finished).toBe(true);
    expect(t.hand!.round).toBe(2);
    t = ok(t, 0, { type: 'start' });
    expect(t.hand!.round).toBe(1);
  });
  test('T28 every level plays whole rounds within the rules, and sees only its own cards', () => {
    const random = seeded(11);
    for (let i = 0; i < 40; i++) {
      let h = pokdeng.deal(options({ min: 10, max: i % 2 ? 10 : 40, dealer: null }), seats(2 + (i % 7)), null, random);
      while (h.turn !== null) {
        const view: View = pokdeng.view(h, h.turn);
        for (const p of view.players) if (p.seat !== h.turn && !handOf(h, p.seat).open) expect(p.cards).toBeNull();
        const next = pokdeng.act(h, h.turn, pokdeng.think(view, (1 + (h.turn % 5)) as Level, random));
        expect(next).not.toBeNull();
        h = next!;
      }
    }
  });
  test('T26 nothing is reported for statistics', () => {
    const t = pass(ok(table(1, [1]), 0, { type: 'start' }));
    expect(pokdeng.outcomes(t.hand!)).toEqual([]);
  });
});

test('a drawn card is the next of the deck', () => expect(handOf(play(dealt('2c 3c  2d Kc  9h', 2), [1, draw]), 1).cards.at(-1)).toBe(card('9h')));
