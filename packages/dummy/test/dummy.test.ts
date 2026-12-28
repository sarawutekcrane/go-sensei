import { cards, card as named, secure, type Card } from '@go-sensei/cards';
import { describe, expect, it } from 'vitest';
import { dummy, faultOf, fits, kindOf, takes, type Action, type Group, type Hand, type Player } from '../src/index.ts';

const c = (names: string): Card[] => cards(names);
const group = (owner: number, names: string): Group => ({ owner, kind: kindOf(c(names))!, cards: c(names).map((x) => ({ card: x, by: owner })) });
const player = (seat: number, names: string, more: Partial<Player> = {}): Player => ({ seat, cards: names ? c(names) : [], born: false, before: 0, seen: [], ...more });
/** A round in the middle of play. Cards that do not matter may be missing. */
const round = (players: Player[], more: Partial<Hand> = {}): Hand => ({
  options: { mode: 'open', target: 500 }, stock: c('2h 3h 4h'), pile: c('3d'), head: named('3d'), dealer: 0, players, groups: [], turn: 0, phase: 'draw',
  opening: false, bornBefore: players[0]!.born, used: [], thrown: null, penalties: [], drawer: 0, result: null, ...more,
});
const go = (h: Hand, ...actions: Action[]): Hand => actions.reduce((now, a) => {
  const next = dummy.act(now, now.turn!, a);
  expect(next, JSON.stringify(a)).not.toBeNull();
  return next!;
}, h);
const refused = (h: Hand, a: Action) => expect(dummy.act(h, h.turn!, a)).toBeNull();
const account = (h: Hand, seat: number) => h.result!.accounts.find((a) => a.seat === seat)!;

describe('groups', () => {
  it('are sets of 3 or 4 and runs with the ace on top only', () => {
    expect([kindOf(c('3h 3d 3s')), kindOf(c('3h 3d 3s 3c')), kindOf(c('Qh Kh Ah')), kindOf(c('4s 2s 3s'))]).toEqual(['set', 'set', 'run', 'run']);
    for (const bad of ['Ad 2d 3d', '3h 4h 5d', '3h 3d', 'Kh Ah 2h', 'Kd Ad 2h']) expect(kindOf(c(bad)), bad).toBeNull();
    expect(kindOf([1, 1, 14])).toBeNull();
    expect([fits(group(0, '3h 4h 5h'), named('2h')), fits(group(0, '3h 4h 5h'), named('6h')), fits(group(0, '3h 4h 5h'), named('7h'))]).toEqual([true, true, false]);
    expect([fits(group(0, 'Qh Kh Ah'), named('2d')), fits(group(0, '3h 3d 3s 3c'), named('3h'))]).toEqual([false, false]);
  });
});

describe('dealing', () => {
  it('gives 11, 9 or 7 cards and turns up one, with 52 different cards in all', () => {
    for (const [n, each, stock] of [[2, 11, 29], [3, 9, 24], [4, 7, 23]] as const) {
      const h = dummy.deal({ mode: 'open', target: 500 }, Array.from({ length: n }, (_, seat) => ({ seat, score: 0 })), null, secure);
      expect([h.players.map((p) => p.cards.length), h.stock.length, h.pile]).toEqual([Array(n).fill(each), stock, [h.head]]);
      expect(new Set([...h.stock, ...h.pile, ...h.players.flatMap((p) => p.cards)]).size).toBe(52);
      expect(h.turn).toBe(h.dealer);
    }
  });

  it('starts with the knocker, or with whoever follows the last one to draw, or the next one there', () => {
    const players = [{ seat: 0, score: 0 }, { seat: 1, score: 0 }, { seat: 3, score: 0 }];
    const after = (knocker: number | null, drawer: number) => {
      const h = round([player(0, ''), player(1, ''), player(2, ''), player(3, '')], { drawer });
      return dummy.deal(h.options, players, { ...h, result: { knocker, kind: null, down: null, accounts: [], winners: [] } }, secure).dealer;
    };
    expect([after(1, 0), after(null, 0), after(null, 3), after(2, 0)]).toEqual([1, 1, 0, 3]);
  });

  it('makes the dealer start from the stock', () => {
    const h = round([player(0, '3h 3s 9c'), player(1, '9d 8d 7d')], { opening: true });
    refused(h, { type: 'take', card: named('3d'), group: c('3d 3h 3s') });
    refused(h, { type: 'discard', card: named('9c') });
    expect(go(h, { type: 'draw' }).phase).toBe('play');
  });
});

describe('taking discards', () => {
  const pile = c('3d 7c Qh 5s 9d');
  it('takes the chosen card and all newer ones, and lays the group at once', () => {
    const h = go(round([player(0, 'Qd Qc 2h'), player(1, '')], { pile }), { type: 'take', card: named('Qh'), group: c('Qh Qd Qc') });
    expect([h.pile, h.players[0]!.cards, h.players[0]!.born]).toEqual([c('3d 7c'), c('2h 5s 9d'), true]);
  });

  it('needs a card held before, may use other taken cards, and leaves one card', () => {
    expect(takes(c('6d 2h'), c('3d 5d 4d'), named('5d'))).toEqual([c('4d 5d 6d')]);
    expect(takes(c('2h'), c('3d 5d 4d'), named('3d'))).toEqual([]); // 3-4-5 has no card from the hand.
    expect(takes(c('6d'), c('5d 4d'), named('5d'))).toEqual([]); // Nothing would be left to discard.
    const h = round([player(0, 'Qd Qc 2h'), player(1, '')], { pile });
    for (const g of ['Qd Qc 2h', 'Qh Qd', '5s 9d Qh']) refused(h, { type: 'take', card: named('Qh'), group: c(g) });
    refused(h, { type: 'take', card: named('8c'), group: c('8c Qd Qc') });
  });

  it('is needed before anything else may be laid', () => {
    const h = go(round([player(0, '8h 8d 8s 2c 9h'), player(1, '')], { groups: [group(1, '5h 6h 7h')] }), { type: 'draw' });
    refused(h, { type: 'meld', cards: c('8h 8d 8s') });
    refused(h, { type: 'lay', card: named('8h'), onto: 0 });
    const born = { ...h, players: [{ ...h.players[0]!, born: true }, h.players[1]!] };
    expect(go(born, { type: 'lay', card: named('8h'), onto: 0 }).groups[0]!.cards.at(-1)).toEqual({ card: named('8h'), by: 0 });
    expect(go(born, { type: 'meld', cards: c('8h 8d 8s') }).groups).toHaveLength(2);
  });
});

describe('points', () => {
  /** Knocks with these cards on the table, keeping one. */
  const knocked = (mine: Group[], down: string, more: Partial<Hand> = {}, born = true, other = player(1, '2d', { born: true })) =>
    go(round([player(0, down, { born }), other], { phase: 'play', groups: mine, bornBefore: born, pile: c('6c'), head: named('6c'), ...more }), { type: 'knock', down: named(down), use: [] });

  it('gives the head 50 and a speto head 100 instead of their own worth', () => {
    expect(account(knocked([group(0, '3s 3h 3d'), group(0, '7d 7c 7h')], '9c', { head: named('3s') }), 0)).toMatchObject({ laid: 30, head: 45, bonus: 50, net: 125 });
    const speto = account(knocked([group(0, 'Qs Qh Qd')], '9c', { head: named('Qs') }), 0);
    expect(speto.laid + speto.head).toBe(120);
  });

  it('counts only a speto among the cards kept face down', () => {
    expect(account(knocked([group(0, 'Th Td Ts')], '2c'), 0)).toMatchObject({ laid: 30, down: 50, bonus: 50, times: 1, net: 130 });
    expect(account(knocked([group(0, 'Th Td Ts')], 'Ah'), 0)).toMatchObject({ down: 0, net: 80 });
  });

  it('doubles for dark or one colour and takes four times both, before penalties', () => {
    const eighty = [group(0, 'Th Td Ts'), group(0, '5h 6h 7h 8h 9h'), group(0, '5s 6s 7s 8s 9s')]; // 30 + 25 + 25
    const penalties = [{ seat: 0, kind: 'dummy' as const, card: 1 }];
    expect(account(knocked(eighty, 'Ac', { penalties }), 0).net).toBe(80);
    expect(account(knocked(eighty, 'Ac', { penalties }, false), 0).net).toBe(210);
    const hearts = [group(0, '2h 3h 4h 5h 6h 7h 8h 9h Th Jh Qh Kh')]; // 40 + 40
    expect(account(knocked(hearts, 'Ac'), 0)).toMatchObject({ laid: 80, times: 2, net: 260 });
    expect(account(knocked(hearts, 'Ac', {}, false), 0)).toMatchObject({ times: 4, net: 520 });
  });

  it('charges the cards left in the hand, twice for those never born when someone knocks', () => {
    const hand = 'Ad Ah Kd Kc Jd 9d 8d 7d'; // 75
    const other = (more: Partial<Player>) => account(knocked([group(0, 'Th Td Ts')], '9c', { penalties: [{ seat: 1, kind: 'dummy', card: 1 }] }, true, player(1, hand, more)), 1);
    expect(other({})).toMatchObject({ loss: 75, lossTimes: 2, net: -200 });
    expect(other({ born: true })).toMatchObject({ lossTimes: 1, net: -125 });
    const over = go(round([player(0, hand), player(1, '2d', { born: true })], { phase: 'last', stock: [] }), { type: 'pass' });
    expect(account(over, 0)).toMatchObject({ lossTimes: 1, net: -75 });
    expect(over.result).toMatchObject({ knocker: null, winners: [1] });
  });

  it('gives cards laid on another group to whoever laid them, and charges its owner for a speto', () => {
    const h = round([player(0, 'Qs 9c 4d', { born: true }), player(1, '2d', { born: true })], { phase: 'play', groups: [group(1, 'Qh Qd Qc'), group(0, '9s Ts Js')] });
    const onOther = go(h, { type: 'lay', card: named('Qs'), onto: 0 });
    expect(onOther.penalties).toEqual([{ seat: 1, kind: 'speto', card: named('Qs') }]);
    expect(onOther.groups[0]!.cards.at(-1)!.by).toBe(0);
    expect(go(h, { type: 'lay', card: named('Qs'), onto: 1 }).penalties).toEqual([]);
  });

  it('shares the win when nobody knocks and the points are equal', () => {
    const over = go(round([player(0, '4d'), player(1, '5c'), player(2, 'Kc')], { phase: 'last', stock: [] }), { type: 'pass' });
    expect(over.result!.winners).toEqual([0, 1]);
  });
});

describe('penalties for a discard', () => {
  const players = (one: string, two: string) => [player(0, one, { born: true }), player(1, two, { born: true })];

  it('are named when the card fits a group or completes one among the discards', () => {
    expect(faultOf(named('8h'), c('2d'), [group(1, '5h 6h 7h')])).toBe('dummy');
    expect(faultOf(named('5s'), c('5h 9d 5c'), [group(1, '6s 7s 8s')])).toBe('full-set');
    expect(faultOf(named('5s'), c('5h 9d'), [])).toBeNull();
  });

  it('are charged once, with the gravest name', () => {
    const start = round(players('5s Kh', '6s 7s Kd'), { phase: 'play', pile: c('5h 9d 5c'), head: named('5h'), groups: [group(0, '2s 3s 4s'), group(1, 'Kc Ks Kh')] });
    const thrown = go(start, { type: 'discard', card: named('5s') });
    expect(thrown.thrown).toMatchObject({ seat: 0, kind: 'full-set' });
    const over = go(thrown, { type: 'take', card: named('5s'), group: c('5s 6s 7s') }, { type: 'knock', down: named('Kd'), use: [] });
    expect(over.penalties).toEqual([{ seat: 0, kind: 'foolish', card: named('5s') }]);
  });

  it('count a thrown card that helps the next player lay the head', () => {
    const start = round(players('4d Kh', '5d Kd 9c'), { phase: 'play' });
    const taken = go(start, { type: 'discard', card: named('4d') }, { type: 'take', card: named('3d'), group: c('3d 4d 5d') });
    expect(taken.thrown).toMatchObject({ seat: 0, kind: 'head' });
    expect(go(taken, { type: 'discard', card: named('Kd') }).penalties).toEqual([{ seat: 0, kind: 'head', card: named('4d') }]);
  });

  it('are not charged when the next player does nothing with the card', () => {
    const start = round(players('4d Kh', '5d Kd 9c'), { phase: 'play' });
    expect(go(start, { type: 'discard', card: named('4d') }, { type: 'draw' }, { type: 'discard', card: named('Kd') }).penalties).toEqual([]);
  });
});

describe('knocking', () => {
  it('needs exactly one card left and a group of one’s own', () => {
    const h = round([player(0, '8h 9c Kd'), player(1, '')], { phase: 'play', groups: [group(1, '5h 6h 7h')] });
    refused(h, { type: 'knock', down: named('Kd'), use: [{ cards: c('8h'), onto: 0 }] });
    const only = round([player(0, '8h Kd'), player(1, '')], { phase: 'play', groups: [group(1, '5h 6h 7h')] });
    refused(only, { type: 'knock', down: named('Kd'), use: [{ cards: c('8h'), onto: 0 }] });
    const dark = round([player(0, '8h Kd 4c 4d 4s'), player(1, '2d')], { phase: 'play', groups: [group(1, '5h 6h 7h')] });
    expect(go(dark, { type: 'knock', down: named('Kd'), use: [{ cards: c('4c 4d 4s'), onto: null }, { cards: c('8h'), onto: 0 }] }).result).toMatchObject({ knocker: 0, kind: 'dark' });
  });

  it('is the only way to part with the last card', () => {
    const h = round([player(0, 'Kd', { born: true }), player(1, '')], { phase: 'play', groups: [group(0, '5h 6h 7h')] });
    refused(h, { type: 'discard', card: named('Kd') });
    expect(dummy.act(h, 0, dummy.basic(h, 0))!.result!.knocker).toBe(0);
  });

  it('gets one last chance after the stock is empty', () => {
    const start = (two: string) => go(round([player(0, 'Kh Qd', { born: true }), player(1, two)], { phase: 'play', stock: [], drawer: 0 }), { type: 'discard', card: named('Kh') });
    expect(start('Kd 9c 2c').result).toMatchObject({ knocker: null }); // No knock is possible, so the round is over.
    const chance = start('Kd Kc 2c');
    expect([chance.phase, chance.turn]).toEqual(['last', 1]);
    refused(chance, { type: 'take', card: named('Kh'), group: c('Kh Kd Kc') });
    refused(chance, { type: 'draw' });
    const over = go(chance, { type: 'knock', down: named('2c'), use: [], take: { card: named('Kh'), group: c('Kh Kd Kc') } });
    expect(over.result).toMatchObject({ knocker: 1, kind: 'dark' });
    expect(account(over, 1)).toMatchObject({ laid: 30, down: 50, bonus: 50, times: 2, net: 260 });
    expect(over.penalties).toEqual([{ seat: 0, kind: 'foolish', card: named('Kh') }]);
  });
});

describe('matches and players', () => {
  it('end after one round, at the target with a single leader, or never', () => {
    const done = (mode: 'single' | 'target' | 'open', scores: number[]) => dummy.finished!(scores, { mode, target: 500 }, null as never);
    expect([done('single', [0, 0]), done('open', [900, 0]), done('target', [499, 0]), done('target', [500, 500]), done('target', [520, 500])]).toEqual([true, false, false, false, true]);
  });

  it('shows closed cards to their owner only, until the round is over', () => {
    const h = round([player(0, 'Kd 9c'), player(1, '2h')]);
    expect(dummy.view(h, 0).players.map((p) => p.cards)).toEqual([c('Kd 9c'), null]);
    expect(dummy.view(h, 0).stock).toBe(3);
  });

  it('refuses malformed actions', () => {
    for (const v of [null, { type: 'take', card: 60, group: [1, 2, 3] }, { type: 'knock', down: 3, use: [{ cards: [], onto: null }] }, { type: 'lay', card: 3 }, { type: 'meld', cards: 'x' }]) expect(dummy.readAction(v)).toBeNull();
    expect(dummy.readOptions({ mode: 'target', target: 10 })).toBeNull();
  });

  it('plays whole rounds at every level and with plain moves, keeping all 52 cards', () => {
    for (const places of [2, 3, 4]) {
      for (let n = 0; n < 6; n++) {
        let h = dummy.deal({ mode: 'open', target: 500 }, Array.from({ length: places }, (_, seat) => ({ seat, score: 0 })), null, secure);
        for (let i = 0; h.turn !== null && i < 400; i++) {
          const level = ((h.turn + n) % 6) as 0 | 1 | 2 | 3 | 4 | 5;
          h = go(h, level === 0 ? dummy.basic(h, h.turn) : dummy.think(dummy.view(h, h.turn), level === 5 ? 3 : level, secure));
          const all = [...h.stock, ...h.pile, ...h.players.flatMap((p) => p.cards), ...h.groups.flatMap((g) => g.cards.map((x) => x.card))];
          expect(new Set(all).size).toBe(52);
          expect(all).toHaveLength(52);
        }
        expect(h.result).not.toBeNull();
      }
    }
  });
});
