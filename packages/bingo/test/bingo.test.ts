import { describe, expect, test } from 'vitest';
import { newTable, tableRules, type Random, type Table } from '@go-sensei/cards';
import { BALLS, CENTER, FULL, LINES, PATTERNS, WAYS, bingo, completed, coveredOf, drawnOf, goal, letterOf, meets, missing, ways, type Action, type BingoCard, type Hand, type Mask, type Options, type Pattern } from '../src/index.ts';

function seeded(seed: number): Random {
  let s = seed;
  return (n) => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return Math.floor((s / 2 ** 32) * n);
  };
}
const options = (more: Partial<Options> = {}): Options => ({ ...bingo.usual, cards: 1, ...more });
const bits = (...cells: number[]): Mask => cells.reduce((m, c) => m | (1 << c), 0);
const all = (cards: readonly BingoCard[]) => cards.map(() => FULL);

describe('cards and balls', () => {
  const seats = Array.from({ length: 8 }, (_, seat) => ({ seat, score: 0, bot: seat > 3, id: `p${seat}` }));
  const cardsOf = (h: Hand) => h.players.flatMap((p) => p.cards);

  test('T02 and T03 eight players with four cards have 32 different ones, with and without the free square', () => {
    for (const free of [true, false]) {
      const cards = cardsOf(bingo.deal(options({ cards: 4, free }), seats, null, seeded(3)));
      expect(new Set(cards.map((c) => c.join())).size).toBe(32);
      for (const card of cards) {
        expect(new Set(card).size).toBe(25);
        card.forEach((n, i) => (free && i === CENTER ? expect(n).toBe(0) : expect(Math.floor((n - 1) / 15)).toBe(i % 5)));
      }
    }
  });
  test('T05 every number from 1 to 75 comes once, with its letter', () => {
    const { balls } = bingo.deal(options(), seats, null, seeded(9));
    expect([...balls].sort((a, b) => a - b)).toEqual(Array.from({ length: BALLS }, (_, i) => i + 1));
    expect([1, 15, 16, 30, 31, 45, 46, 60, 61, 75].map(letterOf).join('')).toBe('BBIINNGGOO');
  });
  test('T01 options from outside are checked', () => {
    expect(bingo.readOptions(options())).toEqual(options());
    for (const wrong of [{ cards: 5 }, { cards: 0 }, { every: 1 }, { every: 61 }, { confirm: 0 }, { confirm: 31 }, { targets: [] }, { targets: ['line', 'line'] }, { targets: ['t'] }, { combine: 'some' }, { random: 7 }, { rounds: 0 }]) expect(bingo.readOptions({ ...options(), ...wrong })).toBeNull();
  });
  test('BG.26 patterns drawn by lot are different and known before the first ball', () => {
    const h = bingo.deal(options({ random: 4, combine: 'stages' }), seats, null, seeded(2));
    expect(new Set(h.targets).size).toBe(4);
    expect(bingo.view(h, 0)).toMatchObject({ targets: h.targets, phase: 'cards', drawn: [] });
  });
});

describe('patterns', () => {
  const done = (covered: Mask) => PATTERNS.filter((p) => meets(covered, p));
  test('T08 the twelve lines and the other patterns, and nothing less', () => {
    expect(LINES).toHaveLength(12);
    for (const line of LINES) {
      expect(done(line)).toEqual(['line']);
      for (let i = 0; i < 25; i++) if (line & (1 << i)) expect(done(line & ~(1 << i))).toEqual([]);
    }
    expect(WAYS['two-lines']).toHaveLength(66);
    expect(done(LINES[0]! | LINES[1]!)).toEqual(['line', 'two-lines']);
    expect(done(bits(0, 4, 20, 24))).toEqual(['corners']);
    expect(done(LINES[10]! | LINES[11]!)).toEqual(['line', 'two-lines', 'corners', 'x']);
    expect(done(bits(2, 7, 10, 11, 12, 13, 14, 17, 22))).toEqual(['line', 'two-lines', 'plus']);
    expect(done(FULL)).toEqual([...PATTERNS]);
    expect(done(FULL & ~1)).not.toContain('full');
    expect(done(bits(1, 7, 13, 19))).toEqual([]); // A short diagonal is no line.
  });
  test('T09 and T10 the free square counts, wrong marks do not', () => {
    const card = Array.from({ length: 25 }, (_, i) => (i === CENTER ? 0 : (i % 5) * 15 + 1 + Math.floor(i / 5)));
    const row = [3, 18, 48, 63]; // The middle row without its middle.
    const marks = bits(10, 11, 13, 14);
    expect(meets(coveredOf(card, marks, new Set(row)), 'line')).toBe(true);
    expect(meets(coveredOf(card, FULL, new Set(row.slice(1))), 'line')).toBe(false);
    expect(meets(coveredOf(card, 0, new Set(row)), 'line')).toBe(false);
    const plain = card.map((n) => n || 33);
    expect(meets(coveredOf(plain, marks, new Set(row)), 'line')).toBe(false);
    expect(meets(coveredOf(plain, FULL, new Set([...row, 33])), 'line')).toBe(true);
  });
  test('T11 and T14 the squares still missing, with shared ones counted once', () => {
    const count = (covered: Mask, all: boolean, ...p: Pattern[]) => missing(covered, ways(p, all));
    expect(count(0, false, 'line', 'full')).toBe(5);
    expect(count(0, true, 'line', 'corners')).toBe(7); // Both diagonals' ends, or an edge with two more corners.
    expect(count(0, true, 'x', 'plus')).toBe(17);
    expect(count(0, true, 'x', 'line', 'two-lines', 'corners')).toBe(9);
    expect(count(1 << CENTER, false, 'two-lines')).toBe(8);
    expect(count(0, true, ...PATTERNS)).toBe(25);
    expect(completed(LINES[3]!, ways(['line', 'corners'], true))).toBeNull();
  });
});

describe('at the table', () => {
  const rules = tableRules(bingo);
  type T = Table<Hand, Options>;
  let id = 0;
  const send = (t: T, seat: number, command: Parameters<typeof rules.handle>[4], now = t.since, step = t.step) => rules.handle(t, seat, `command-${id++}`, step, command, now, seeded(id));
  const ok = (...args: Parameters<typeof send>): T => {
    const { table, refused } = send(...args);
    expect(refused).toBeNull();
    return table;
  };
  const act = (action: Action) => ({ type: 'act', action }) as const;
  const start = { type: 'start' } as const;
  function table(people: number, bots: number, o: Partial<Options> = {}): T {
    let t = newTable<Hand, Options>(options(o), { time: null, grace: 60, speed: 'normal' }, people + bots);
    for (let i = 0; i < people; i++) t = rules.sit(t, `person-${i}`, `P${i}`)!.table;
    for (let i = 0; i < bots; i++) t = ok(t, 0, { type: 'bot', seat: people + i, level: 1 });
    return t;
  }
  const begun = (...args: Parameters<typeof table>) => ok(ok(table(...args), 0, start), 0, act({ type: 'begin' }));
  /** The same table with these balls coming first. */
  const rig = (t: T, first: readonly number[]): T => ({ ...t, hand: { ...t.hand!, balls: [...first, ...t.hand!.balls.filter((b) => !first.includes(b))] } });
  const cardOf = (t: T, seat: number, n = 0) => t.hand!.players.find((p) => p.seat === seat)!.cards[n]!;
  /** The numbers on some squares of a card. */
  const numbers = (card: BingoCard, way: Mask) => card.filter((n, i) => n > 0 && way & (1 << i));
  const next = (t: T) => rules.tick(t, rules.due(t)!, seeded(1));
  const balls = (t: T, n: number) => {
    while (t.hand!.out < n) t = t.hand!.options.draw === 'manual' ? ok(t, 0, act({ type: 'draw', after: t.hand!.out })) : next(t);
    return t;
  };
  const claim = (t: T, seat: number) => act({ type: 'claim', marks: all(t.hand!.players.find((p) => p.seat === seat)!.cards) });
  const manual = { draw: 'manual', marking: 'manual', claim: 'manual' } as const;
  /** Nobody else completes a line with these few balls. */
  const quick = (t: T, seat: number, way = LINES[0]!) => { const n = numbers(cardOf(t, seat), way); return balls(rig(t, n), n.length); };

  test('T01 one person plays alone, a table for several needs two', () => {
    expect(ok(table(1, 0), 0, start).playing).toBe(true);
    const lonely = rules.sit(newTable<Hand, Options>(options(), { time: null, grace: 60, speed: 'normal' }, 4), 'a', 'A')!.table;
    expect(send(lonely, 0, start).refused).toBe('not-now');
    expect(ok(table(2, 6), 0, start).hand!.players).toHaveLength(8);
  });

  test('T04 cards can be changed only before the balls, stay for the next round, and start without marks', () => {
    let t = ok(table(2, 0, { ...manual, cards: 2 }), 0, start);
    const [a, b] = t.hand!.players[0]!.cards;
    t = ok(t, 0, act({ type: 'cards', card: 1 }));
    expect(cardOf(t, 0)).toEqual(a);
    expect(cardOf(t, 0, 1)).not.toEqual(b);
    const other = cardOf(t, 1);
    t = ok(t, 0, act({ type: 'cards', card: null }));
    expect(cardOf(t, 0)).not.toEqual(a);
    expect(cardOf(t, 1)).toEqual(other);
    expect(send(t, 1, act({ type: 'begin' })).refused).toBe('not-host');
    t = quick(ok(t, 0, act({ type: 'begin' })), 0);
    expect(send(t, 0, act({ type: 'cards', card: 0 })).refused).toBe('illegal');
    expect(send(t, 0, { type: 'options', options: options({ free: false }) }).refused).toBe('not-now');
    const kept = cardOf(t, 0);
    t = next(ok(t, 0, claim(t, 0)));
    expect(t.playing).toBe(false);
    expect(send(t, 1, { type: 'options', options: options() }).refused).toBe('not-host');
    let same = ok(t, 0, start);
    expect(cardOf(same, 0)).toEqual(kept);
    expect(same.hand).toMatchObject({ round: 2, out: 0, wins: [], results: [], stage: 0 });
    expect(same.hand!.players[0]!.marks).toEqual([0, 0]);
    same = ok(ok(t, 0, { type: 'options', options: options({ free: false, cards: 2 }) }), 0, start);
    expect(cardOf(same, 0)[CENTER]).toBeGreaterThan(30);
  });

  test('T05 and T20 after ball 75 nothing more is drawn, and without a bingo the round ends with no winner', () => {
    let t = balls(begun(2, 0, manual), BALLS);
    expect(t.hand!.phase).toBe('final');
    expect(send(t, 0, act({ type: 'draw', after: 74 })).refused).toBe('illegal');
    expect(bingo.readAction({ type: 'draw', after: 75 })).toBeNull();
    expect(rules.due(t)).toBe(t.since + 5000);
    t = next(t);
    expect(t.playing).toBe(false);
    expect(t.hand!.results).toEqual([{ patterns: ['line'], wins: [], balls: 75 }]);
    expect(rules.due(t)).toBeNull();
  });

  test('T06 balls come at the chosen time, or by hand and never twice for one request', () => {
    for (const every of [8, 5, 3, 17]) {
      const t = balls(begun(1, 0, { every }), 1);
      expect(rules.due(t)! - t.since).toBe(every * 1000);
      expect(rules.tick(t, t.since + every * 1000 - 1, seeded(1))).toBe(t);
      expect(send(t, 0, act({ type: 'draw', after: 1 })).refused).toBe('illegal');
    }
    let t = begun(2, 0, manual);
    expect(rules.due(t)).toBeNull();
    const { step } = t;
    t = ok(t, 0, act({ type: 'draw', after: 0 }));
    expect(send(t, 0, act({ type: 'draw', after: 0 }), t.since, step).refused).toBe('illegal');
    expect(t.hand!.out).toBe(1);
  });

  test('T07 and T25 the host lets someone else draw, takes it back, and gets it back when they leave', () => {
    let t = begun(3, 1, manual);
    const draw = (t: T) => act({ type: 'draw', after: t.hand!.out });
    expect(send(t, 1, draw(t)).refused).toBe('not-your-turn');
    expect(send(t, 1, { type: 'caller', seat: 1 }).refused).toBe('not-host');
    expect(send(t, 0, { type: 'caller', seat: 3 }).refused).toBe('not-now'); // A computer player.
    t = ok(t, 0, { type: 'caller', seat: 1 });
    expect(rules.view(t, 2, 'X', () => true, 0)).toMatchObject({ caller: 1, host: 0 });
    expect(send(t, 0, draw(t)).refused).toBe('not-your-turn');
    t = ok(t, 1, draw(t));
    expect(send(t, 1, { type: 'close' }).refused).toBe('not-host');
    t = ok(ok(t, 0, { type: 'caller', seat: 2 }), 2, act({ type: 'draw', after: 1 }));
    expect(send(t, 1, draw(t)).refused).toBe('not-your-turn');
    t = rules.setAway(t, 2, 1000);
    t = rules.tick(t, 61_000, seeded(1));
    expect(rules.view(t, 0, 'X', () => true, 0).caller).toBe(0);
    t = ok(t, 0, draw(t));
    expect(t.hand!.out).toBe(3);
    t = ok(t, 0, { type: 'leave' }); // The host goes as well: the next person takes over and the round goes on.
    expect(t).toMatchObject({ host: 1, playing: true });
    expect(ok(t, 1, draw(t)).hand!.out).toBe(4);
  });

  test('T12 a wrong call costs two seconds and nothing else', () => {
    let t = balls(begun(2, 0, manual), 2);
    const { step, since } = t;
    const said = send(t, 0, claim(t, 0), since + 100);
    expect(said.quiet).toBe(true); // The others notice nothing.
    t = said.table;
    expect(t).toMatchObject({ step, since });
    expect(rules.view(t, 0, 'X', () => true, 0).hand!.wrong).toBe(1);
    t = quick(t, 0);
    t = { ...t, hand: { ...t.hand!, players: t.hand!.players.map((p) => ({ ...p, locked: t.since + 2000 })) } };
    expect(send(t, 0, claim(t, 0), t.since + 1999).refused).toBe('illegal');
    expect(ok(t, 0, claim(t, 0), t.since + 2000).hand!.wins).toHaveLength(1);
  });

  test('T10 marks can be set early and taken away, and only right ones win', () => {
    let t = begun(2, 0, manual);
    t = ok(t, 0, act({ type: 'mark', marks: [FULL] }));
    expect(send(t, 0, claim(t, 0)).table.hand!.wins).toEqual([]);
    t = ok(t, 0, act({ type: 'mark', marks: [0] }));
    expect(t.hand!.players[0]!.marks).toEqual([0]);
    t = quick(t, 0);
    expect(send(t, 0, act({ type: 'claim', marks: [0] })).table.hand!.wins).toEqual([]);
    expect(goal(t.hand!).patterns).toEqual(['line']);
  });

  test('T18 and T19 the first bingo stops the balls, others confirm in the same time, and late ones are refused', () => {
    let t = begun(3, 0, { ...manual, confirm: 7 });
    const [a, b] = [numbers(cardOf(t, 0), LINES[0]!), numbers(cardOf(t, 1), LINES[1]!)];
    t = balls(rig(t, [...new Set([...b, ...a])]), new Set([...a, ...b]).size); // Player 1 had it first and said nothing.
    const { out } = t.hand!;
    t = ok(t, 0, claim(t, 0), t.since + 900);
    expect(t.hand).toMatchObject({ phase: 'window', out });
    const opened = t.since;
    expect(rules.due(t)).toBe(opened + 7000);
    expect(send(t, 0, act({ type: 'draw', after: out }), opened + 10).refused).toBe('illegal');
    const again = ok(t, 0, claim(t, 0), opened + 10);
    expect(again.hand!.wins).toHaveLength(1);
    t = ok(t, 1, claim(t, 1), opened + 6900);
    expect(rules.due(t)).toBe(opened + 7000); // Nobody gets more time.
    expect(rules.view(t, 2, 'X', () => true, 0).hand).toMatchObject({ won: [0, 1], closes: 7000 });
    t = next(t);
    expect(t.hand!.results[0]!.wins.map((w) => w.seat)).toEqual([0, 1]);
    expect(send(t, 2, claim(t, 2), opened + 7001).refused).toBe('not-now');
    expect(t.seats.map((s) => s!.score)).toEqual([1, 1, 0]);
    expect(rules.tick(t, opened + 9000, seeded(1))).toBe(t);
  });

  test('T11 marking and calling in all four ways', () => {
    for (const marking of ['auto', 'manual'] as const) {
      for (const how of ['auto', 'manual'] as const) {
        let t = quick(begun(2, 0, { draw: 'manual', marking, claim: how }), 0);
        if (how === 'manual') t = ok(t, 0, act({ type: 'claim', marks: marking === 'auto' ? [0] : [FULL] }));
        else if (marking === 'manual') {
          expect(t.hand!.wins).toEqual([]);
          t = ok(t, 0, act({ type: 'mark', marks: [LINES[0]!] }));
        }
        expect(t.hand!.wins.map((w) => [w.seat, w.way])).toEqual([[0, LINES[0]]]);
        if (how === 'auto') expect(send(t, 1, claim(t, 1)).refused).toBe('illegal');
      }
    }
  });

  test('T13 any pattern is enough, and several cards make one winner', () => {
    let t = begun(2, 0, { ...manual, cards: 2, targets: ['full', 'corners', 'line'] });
    const n = [...new Set([...numbers(cardOf(t, 0, 0), LINES[0]! | bits(20, 24)), ...numbers(cardOf(t, 0, 1), LINES[0]!)])];
    t = ok(balls(rig(t, n), n.length), 0, act({ type: 'claim', marks: [FULL, FULL] }));
    expect(t.hand!.wins).toHaveLength(1);
    expect(t.hand!.wins[0]).toMatchObject({ card: 0, patterns: ['corners', 'line'] });
  });

  test('T14 all patterns must be on one card', () => {
    let t = begun(2, 0, { ...manual, cards: 2, targets: ['line', 'corners'], combine: 'all' });
    const split = [...new Set([...numbers(cardOf(t, 0, 0), LINES[2]!), ...numbers(cardOf(t, 0, 1), bits(0, 4, 20, 24))])];
    const rest = numbers(cardOf(t, 0, 0), bits(0, 4, 20, 24)).filter((x) => !split.includes(x));
    t = balls(rig(t, [...split, ...rest]), split.length);
    // The two cards might by chance share enough numbers; this deal does not.
    expect(send(t, 0, claim(t, 0)).table.hand!.wins).toEqual([]);
    t = balls(t, split.length + rest.length);
    expect(ok(t, 0, claim(t, 0)).hand!.wins[0]).toMatchObject({ card: 0, patterns: ['line', 'corners'] });
  });

  test('T15 and T16 stages go on with the same cards, marks and balls, and earlier winners stay in', () => {
    let t = begun(2, 0, { ...manual, targets: ['corners', 'line', 'full'], combine: 'stages', rounds: 1 });
    const n = numbers(cardOf(t, 0), LINES[0]! | bits(20, 24));
    t = balls(rig(t, n), n.length);
    t = next(ok(t, 0, claim(t, 0)));
    expect(t.hand).toMatchObject({ stage: 1, phase: 'draw', out: n.length, wins: [] });
    expect(t.playing).toBe(true);
    t = next(ok(t, 0, claim(t, 0))); // The line was there already: no ball in between.
    expect(t.hand).toMatchObject({ stage: 2, out: n.length });
    expect(t.hand!.results.map((r) => [r.patterns, r.wins[0]!.seat, r.balls])).toEqual([[['corners'], 0, n.length], [['line'], 0, n.length]]);
    t = balls(t, BALLS);
    t = next(ok(ok(t, 1, claim(t, 1)), 0, claim(t, 0)));
    expect(t).toMatchObject({ playing: false, finished: true });
    expect(t.hand!.results[2]!.wins.map((w) => w.seat)).toEqual([1, 0]);
    expect(t.seats.map((s) => s!.score)).toEqual([1, 1]); // One round won, however many stages.
  });

  test('T17 stages left after ball 75 each get their time and may end without a winner', () => {
    let t = balls(begun(2, 0, { ...manual, targets: ['line', 'x', 'plus'], combine: 'stages' }), BALLS);
    t = next(t);
    expect(t.hand).toMatchObject({ stage: 1, phase: 'final', out: 75 });
    t = next(ok(t, 1, claim(t, 1)));
    t = next(t);
    expect(t.playing).toBe(false);
    expect(t.hand!.results.map((r) => r.wins.map((w) => w.seat))).toEqual([[], [1], []]);
    // Called by the table itself, all three are settled at once.
    let auto = begun(2, 0, { targets: ['full', 'line'], combine: 'stages', marking: 'auto', claim: 'auto' });
    while (auto.playing) auto = next(auto);
    expect(auto.hand!.results[1]).toMatchObject({ balls: auto.hand!.results[0]!.balls });
    expect(auto.hand!.results[1]!.wins).toHaveLength(2);
  });

  test('T21 one round, a number of rounds, or until the table is closed', () => {
    for (const rounds of [1, 2, null]) {
      let t = table(1, 1, { rounds, marking: 'auto', claim: 'auto' });
      for (let i = 1; i <= 3; i++) {
        expect(rules.due(t)).toBeNull(); // Nothing starts by itself.
        t = ok(ok(t, 0, start), 0, act({ type: 'begin' }));
        while (t.playing) t = next(t);
        expect(t.finished).toBe(i === rounds);
        if (t.finished) break;
      }
      if (t.finished) expect(ok(t, 0, start)).toMatchObject({ finished: false, hand: { round: 1 }, seats: [{ score: 0 }, { score: 0 }] });
    }
  });

  test('T22 alone a pause is at once; with others everyone must agree; an open table has none', () => {
    const pause = (yes = true) => act({ type: 'pause', yes });
    let t = balls(begun(1, 2, { every: 8 }), 1);
    t = ok(t, 0, pause(), t.since + 3000);
    expect(rules.due(t)).toBeNull();
    expect(rules.view(t, 0, 'X', () => true, 0).hand!.paused).toBe(true);
    t = ok(t, 0, act({ type: 'resume' }), t.since + 60_000);
    expect(rules.due(t)! - t.since).toBe(5000); // What was left of the eight seconds.

    t = ok(begun(3, 1), 1, pause());
    expect(t.hand).toMatchObject({ paused: null, asked: { by: 1, yes: [1] } });
    expect(ok(t, 2, pause(false)).hand!.asked).toBeNull();
    t = ok(ok(t, 2, pause()), 0, pause());
    expect(t.hand!.paused).not.toBeNull();
    expect(send({ ...begun(2, 0), open: true }, 0, pause()).refused).toBe('not-now');
    const closing = quick(begun(1, 0, manual), 0);
    expect(send(ok(closing, 0, claim(closing, 0)), 0, pause()).refused).toBe('illegal');
  });

  test('T23 computer players mark and call right, all at the same pace, and nobody is sent the balls to come', () => {
    let t = begun(1, 7, { cards: 4, confirm: 5 });
    while (t.hand!.phase === 'draw') {
      for (const seat of [0, 1, null]) {
        const view = bingo.view(t.hand!, seat);
        expect(view.drawn).toEqual(drawnOf(t.hand!));
        expect(view).not.toHaveProperty('balls');
        expect(view.players.every((p) => p.cards === null)).toBe(true);
      }
      t = next(t);
    }
    expect(t.hand!.wins.length).toBeGreaterThan(0);
    for (const w of t.hand!.wins) expect(meets(coveredOf(cardOf(t, w.seat, w.card), FULL, new Set(drawnOf(t.hand!))), 'line')).toBe(true);
    expect(bingo.outcomes(t.hand!)).toEqual([]);
  });

  test('T23 with equal cards everyone wins about as often', () => {
    const won = [0, 0, 0, 0];
    for (let i = 0; i < 400; i++) {
      let h = bingo.act(bingo.deal(options({ marking: 'auto', claim: 'auto' }), [0, 1, 2, 3].map((seat) => ({ seat, score: 0, bot: seat > 0, id: `${seat}` })), null, seeded(i * 7919 + 1)), 0, { type: 'begin' }, { now: 0, since: 0, random: seeded(1) })!;
      while (!h.over) h = bingo.live!.go(h);
      for (const w of h.results[0]!.wins) won[w.seat]!++;
    }
    for (const n of won) expect(n).toBeGreaterThan(70);
    for (const n of won) expect(n).toBeLessThan(160);
  });

  test('T24 whoever comes during a round waits, a reconnect keeps the marks, and staying away ends the round for them', () => {
    let t = newTable<Hand, Options>(options(manual), { time: null, grace: 60, speed: 'normal' }, 3);
    for (const p of ['a', 'b']) t = rules.sit(t, p, p)!.table;
    t = balls(ok(ok(t, 0, start), 0, act({ type: 'begin' })), 3);
    t = rules.sit(t, 'c', 'c')!.table;
    expect(rules.view(t, 2, 'X', () => true, 0).hand!.cards).toEqual([]);
    expect(send(t, 2, claim(t, 0)).refused).toBe('not-your-turn');
    t = ok(t, 1, act({ type: 'mark', marks: [5] }));
    t = rules.setAway(rules.setAway(t, 1, 1000), 1, null);
    expect(rules.view(t, 1, 'X', () => true, 0).hand).toMatchObject({ marks: [5], drawn: drawnOf(t.hand!) });
    t = rules.tick(rules.setAway(t, 1, 2000), 62_000, seeded(1));
    t = rules.setAway(t, 1, null); // Back too late for this round, but the chair is still theirs.
    t = quick(t, 1);
    expect(send(t, 1, claim(t, 1)).refused).toBe('illegal');
    t = next(balls(t, BALLS));
    expect(ok(t, 0, start).hand!.players.map((p) => p.seat)).toEqual([0, 1, 2]);
  });
});
