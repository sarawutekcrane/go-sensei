import { cards, rankOf, secure, type Card, type Random } from '@go-sensei/cards';
import { describe, expect, it } from 'vitest';
import { categoryOf, legal, poker, score, splitPots, type Action, type Hand, type Options } from '../src/index.ts';

const seeded = (seed: number): Random => (below) => {
  seed = (seed * 48271) % 2147483647;
  return seed % below;
};
const OPTIONS: Options = { stack: 100, small: 1, big: 2, refill: true };
const deal = (stacks: number[], options = OPTIONS, last: Hand | null = null, random = seeded(3)) => poker.deal(options, stacks.map((s, seat) => ({ seat, score: s })), last ?? ({ button: stacks.length - 2 } as Hand), random);
/** The hand with chosen cards; every other card keeps its place in the deck. */
const fix = (h: Hand, own: Record<number, string>, board: string): Hand => {
  const used = new Set([...Object.values(own).flatMap(cards), ...cards(board)]);
  const spare = Array.from({ length: 52 }, (_, c) => c).filter((c) => !used.has(c));
  return { ...h, players: h.players.map((p) => ({ ...p, cards: (own[p.seat] ? cards(own[p.seat]!) : [spare.pop()!, spare.pop()!]) as [Card, Card] })), deck: [...spare, ...cards(board).reverse()] };
};
const act = (h: Hand, ...actions: (Action | 'fold' | 'check' | 'call' | number)[]) => actions.reduce<Hand>((s, a) => {
  const next = poker.act(s, s.turn!, typeof a === 'number' ? { type: 'raise', to: a } : typeof a === 'string' ? { type: a } : a);
  if (!next) throw new Error(`${JSON.stringify(a)} was refused for seat ${s.turn}`);
  return next;
}, h);
const stacks = (h: Hand) => h.players.map((p) => p.stack);

describe('hand ranking', () => {
  it.each([
    ['As Kd 9h 7c 5s 3d 2c', 'high'], ['As Ad 9h 7c 5s 3d 2c', 'pair'], ['As Ad 9h 9c 5s 5d 2c', 'two-pair'], ['As Ad Ah 9c 5s 3d 2c', 'three'],
    ['As 2d 3h 4c 5s Kd Kc', 'straight'], ['Ts Jd Qh Kc As 3d 2c', 'straight'], ['Qs Kd As 2c 3h 7d 9c', 'high'], ['2s 5s 9s Js Ks Kd Kc', 'flush'],
    ['As Ad Ah 9c 9s 3d 2c', 'full-house'], ['As Ad Ah 9c 9s 9d 2c', 'full-house'], ['As Ad Ah Ac 9s 9d 9c', 'four'], ['As 2s 3s 4s 5s 6d 7d', 'straight-flush'],
  ])('%s is %s', (names, category) => expect(categoryOf(score(cards(names)))).toBe(category));

  it('compares kickers, uses only five cards, and ignores suits', () => {
    const better = (a: string, b: string) => expect(score(cards(a))).toBeGreaterThan(score(cards(b)));
    const same = (a: string, b: string) => expect(score(cards(a))).toBe(score(cards(b)));
    better('As Ad Kh 7c 5s', 'Ac Ah Qh Jc Ts');
    better('6s 5d 4h 3c 2s', '5s 4d 3h 2c As');
    better('Ks Kd 2h 2c As', 'Ks Kd 2h 2c Qs');
    better('3s 3d 3h 2c 2s', '2h 2d 2c As Ad');
    same('As Ad Kh Qc Js 9d 2c', 'Ac Ah Ks Qd Jh 8c 3d');
    same('As Ks 9h 9d 4c 4d 2h', 'As Kd 9h 9d 4c 4d 3h');
    same('2s 3d Th Jd Qh Kc As', '4s 5d Th Jd Qh Kc As');
  });

  it('counts the categories of all five-card hands with the ace of spades and the king of hearts', () => {
    const rest = Array.from({ length: 52 }, (_, c) => c).filter((c) => !cards('As Kh').includes(c));
    const count: Record<string, number> = {};
    for (let a = 0; a < 50; a++) for (let b = a + 1; b < 50; b++) for (let c = b + 1; c < 50; c++) {
      const name = categoryOf(score([...cards('As Kh'), rest[a]!, rest[b]!, rest[c]!]));
      count[name] = (count[name] ?? 0) + 1;
    }
    expect(count).toEqual({ high: 44 * 40 * 36 / 6 - 64, straight: 64, pair: 6 * 44 * 40 / 2 + 11 * 6 * 40, 'two-pair': 9 * 44 + 2 * 3 * 11 * 6, three: 2 * 3 * 44 + 11 * 4, 'full-house': 2 * 9, four: 2 });
  });
});

describe('a hand of poker', () => {
  it('posts blinds and moves the button; with two players the button has the small blind and acts first', () => {
    const three = deal([100, 100, 100]); // Button moves from 1 to 2.
    expect([three.button, three.turn, stacks(three)]).toEqual([2, 2, [99, 98, 100]]);
    const two = deal([100, 100], OPTIONS, { button: 1 } as Hand);
    expect([two.button, two.turn, stacks(two)]).toEqual([0, 0, [99, 98]]);
    expect(act(two, 'call', 'check').turn).toBe(1); // After the flop the other player starts.
  });

  it('gives the big blind the last word, and ends without showing cards when all others fold', () => {
    const h = act(deal([100, 100, 100]), 'call', 'call');
    expect([h.turn, h.board.length]).toEqual([1, 0]);
    const over = act(deal([100, 100, 100]), 'fold', 'fold');
    expect(stacks(over)).toEqual([99, 101, 100]);
    expect(poker.view(over, 0).players.map((p) => p.cards !== null)).toEqual([true, false, false]);
  });

  it('holds raises to the size of the last full raise', () => {
    const h = deal([100, 100, 100]);
    expect(legal(h)).toEqual({ call: 2, raise: { min: 4, max: 100 } });
    const up = act(h, 10);
    expect(legal(up)!.raise).toEqual({ min: 18, max: 100 });
    for (const a of [{ type: 'raise', to: 17 }, { type: 'raise', to: 101 }, { type: 'check' }] as const) expect(poker.act(up, up.turn!, a)).toBeNull();
    expect(poker.act(up, 2, { type: 'call' })).toBeNull(); // Not their turn.
    expect(poker.act(act(h, 'call', 'call'), 1, { type: 'fold' })).toBeNull();
  });

  it('a short all-in does not open the betting again until short raises add up to a full one', () => {
    let s = deal([30, 200, 200, 200], OPTIONS, { button: 2 } as Hand); // Button 3, blinds 0 and 1, seat 2 starts.
    s = act(s, 20, 'fold', 30, 'fold'); // Seat 0 all in with 30, a raise of 10 where 18 is a full one.
    expect([s.turn, legal(s)]).toEqual([2, { call: 10, raise: null }]);
    let two = deal([30, 45, 200, 200], OPTIONS, { button: 2 } as Hand);
    two = act(two, 20, 'fold', 30, 45); // Two short raises: 10 and 15 make 25.
    expect([two.turn, legal(two)!.call, legal(two)!.raise]).toEqual([2, 25, null]); // Nobody left to answer.
    let live = deal([30, 45, 200, 200], OPTIONS, { button: 2 } as Hand);
    live = act(live, 20, 'call', 30, 45);
    expect([live.turn, legal(live)]).toEqual([2, { call: 25, raise: { min: 63, max: 200 } }]);
  });

  it('splits main and side pots, returns what nobody called, and gives odd chips from the left of the button', () => {
    let h = fix(deal([20, 50, 200, 100]), { 0: 'As Ah', 1: 'Ks Kh', 2: 'Qs Qh', 3: '7c 2d' }, 'Jd 9c 8h 4s 3d');
    expect(h.turn).toBe(2);
    h = act(h, 200, 'fold', 'call', 'call');
    expect(h.result!.pots).toEqual([{ amount: 60, shares: [{ seat: 0, amount: 60 }] }, { amount: 60, shares: [{ seat: 1, amount: 60 }] }]);
    expect(stacks(h)).toEqual([60, 60, 150, 100]);

    let odd = fix(deal([100, 100, 100]), { 0: 'As 2h', 1: 'Ad 2c', 2: '7c 6d' }, 'Kd Qc Jh 9s 9d'); // Button 2.
    odd = act(odd, 5, 'call', 'call', ...Array<'check'>(9).fill('check'));
    expect(odd.result!.pots).toEqual([{ amount: 15, shares: [{ seat: 0, amount: 8 }, { seat: 1, amount: 7 }] }]);
  });

  it('keeps folded chips in the pot', () => {
    expect(splitPots([{ seat: 0, total: 10, folded: true }, { seat: 1, total: 30, folded: false }, { seat: 2, total: 30, folded: false }])).toEqual([{ amount: 70, seats: [1, 2] }]);
    expect(splitPots([{ seat: 0, total: 10, folded: false }, { seat: 1, total: 30, folded: true }, { seat: 2, total: 30, folded: false }])).toEqual([{ amount: 30, seats: [0, 2] }, { amount: 40, seats: [2] }]);
  });

  it('plays blinds that put someone all in', () => {
    const h = deal([1, 100], OPTIONS, { button: 1 } as Hand); // Seat 0 is the button with one chip.
    expect(h.result).not.toBeNull();
    expect(stacks(h).reduce((a, b) => a + b)).toBe(101);
    const short = deal([100, 1], OPTIONS, { button: 1 } as Hand); // The big blind has only one chip, which the small blind already covers.
    expect(short.result).not.toBeNull();
  });

  it('shows losing cards only when they had to be shown', () => {
    const board = 'Jd 9c 8h 4s 3d';
    let h = fix(deal([100, 100], OPTIONS, { button: 1 } as Hand), { 0: 'As Ah', 1: 'Ks Kh' }, board);
    h = act(h, 'call', 'check', 'check', 'check', 'check', 'check', 'check', 10, 'call'); // Seat 0 bets last and shows first.
    expect(h.players.map((p) => p.shown)).toEqual([true, false]);
    expect(poker.view(h, null).players[1]!.cards).toBeNull();
    let all = fix(deal([100, 100], OPTIONS, { button: 1 } as Hand), { 0: 'As Ah', 1: 'Ks Kh' }, board);
    all = act(all, 100, 'call');
    expect(all.players.map((p) => p.shown)).toEqual([true, true]);
  });

  it('never lets a player see a closed card or the deck', () => {
    const h = deal([100, 100, 100]);
    const text = JSON.stringify(poker.view(h, 1));
    expect(poker.view(h, 1).players.map((p) => p.cards)).toEqual([null, h.players[1]!.cards, null]);
    expect(text).not.toContain('deck');
  });

  it('keeps every chip through thousands of random hands, with legal computer players', () => {
    const random = seeded(11);
    let last: Hand | null = null;
    for (let n = 0; n < 1500; n++) {
      const count = 2 + random(5);
      const scores = Array.from({ length: count }, () => 1 + random(60));
      const sum = scores.reduce((a, b) => a + b);
      let h: Hand = poker.deal(OPTIONS, scores.map((s, seat) => ({ seat, score: s })), last, random);
      for (let steps = 0; h.turn !== null; steps++) {
        expect(steps).toBeLessThan(200);
        const can = legal(h)!;
        const roll = random(10);
        const a: Action = roll < 3 && can.raise ? { type: 'raise', to: can.raise.min + random(can.raise.max - can.raise.min + 1) } : roll === 3 && can.call > 0 ? { type: 'fold' } : n % 25 === 0 ? poker.think(poker.view(h, h.turn), 2, random) : can.call > 0 ? { type: 'call' } : { type: 'check' };
        h = poker.act(h, h.turn, a)!;
        expect(h).not.toBeNull();
      }
      expect(h.players.reduce((a, p) => a + p.stack, 0)).toBe(sum);
      expect(h.players.every((p) => p.stack >= 0 && Number.isInteger(p.stack))).toBe(true);
      last = h;
    }
  });

  it('refuses bad options and actions from the network', () => {
    for (const v of [null, {}, { ...OPTIONS, small: 3 }, { ...OPTIONS, stack: 3 }, { ...OPTIONS, big: 1.5 }, { ...OPTIONS, refill: 1 }, { ...OPTIONS, stack: 1e9 }]) expect(poker.readOptions(v)).toBeNull();
    for (const v of [null, {}, { type: 'raise' }, { type: 'raise', to: -1 }, { type: 'raise', to: 2.5 }, { type: 'win' }]) expect(poker.readAction(v)).toBeNull();
  });

  it('shuffles all 52 cards with unpredictable numbers', () => {
    const h = deal([100, 100], OPTIONS, null, secure);
    expect(new Set([...h.deck, ...h.players.flatMap((p) => p.cards)]).size).toBe(52);
    expect(Math.max(...h.deck.map(rankOf))).toBe(12);
  });
});

it('counts a hand as won by gaining chips, in big blinds', () => {
  const counts = (h: Hand) => poker.outcomes(h).map((o) => [o.won, o.gain]);
  // Heads-up: the button calls, the other bets and everyone else gives up. The uncalled bet is no gain.
  const h = deal([100, 100]);
  const other = h.players.find((p) => p.seat !== h.turn)!.seat;
  const out = poker.outcomes(act(h, 'call', 20, 'fold'));
  expect(out.find((o) => o.seat === other)).toMatchObject({ won: true, gain: 1 });
  expect(out.reduce((sum, o) => sum + o.gain, 0)).toBe(0);
  const tie = fix(deal([100, 100]), { 0: 'As Kd', 1: 'Ah Kc' }, '2c 7d 9h Js 4c');
  expect(counts(act(tie, 'call', 'check', 'check', 'check', 'check', 'check', 'check', 'check'))).toEqual([[null, 0], [null, 0]]);
});
