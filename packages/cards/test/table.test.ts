import { poker, type Action, type Hand, type Options } from '@go-sensei/poker';
import { describe, expect, it } from 'vitest';
import { newTable, readTableSettings, secure, tableRules, type Table, type TableCommand } from '../src/index.ts';

const rules = tableRules(poker);
type T = Table<Hand, Options>;
const OPTIONS: Options = { stack: 100, small: 1, big: 2, refill: true };
let ids = 0;
const send = (t: T, seat: number, command: TableCommand<Action>, now = 0, version = t.step) => rules.handle(t, seat, `command-${ids++}`, version, command, now, secure);
const ok = (t: T, seat: number, command: TableCommand<Action>, now = 0): T => {
  const out = send(t, seat, command, now);
  expect(out.refused).toBeNull();
  return out.table;
};
const sit = (t: T, id: string) => rules.sit(t, id, null)!.table;
const open = (people = 2, time: number | null = 20): T => {
  let t = newTable<Hand, Options>(OPTIONS, { time, grace: 60, speed: 'fast' }, 6);
  for (let i = 0; i < people; i++) t = sit(t, `person-${i}`);
  return t;
};
/** Lets the table run until the hand is over. */
const finish = (t: T, now: number) => {
  for (let n = 0; t.playing && n < 300; n++) {
    now = Math.max(now, rules.due(t)!);
    t = rules.tick(t, now, secure);
  }
  expect(t.playing).toBe(false);
  return { t, now };
};

describe('card tables', () => {
  it('lets only the host start, add computer players and close', () => {
    let t = open(1);
    expect(send(t, 0, { type: 'start' }).refused).toBe('not-now'); // One player is not enough.
    t = ok(t, 0, { type: 'bot', seat: 3, level: 2 });
    t = sit(t, 'second');
    for (const c of [{ type: 'start' }, { type: 'bot', seat: 4, level: 1 }, { type: 'close' }] as const) expect(send(t, 1, c).refused).toBe('not-host');
    expect(send(t, 0, { type: 'bot', seat: 1, level: 1 }).refused).toBe('not-now'); // A person sits there.
    t = ok(t, 0, { type: 'start' });
    expect(t.hand!.players.map((p) => p.seat)).toEqual([0, 1, 3]);
    expect(send(t, 0, { type: 'bot', seat: 3, level: null }).refused).toBe('not-now'); // Not during a hand.
  });

  it('plays a repeated command once and refuses one for an older state', () => {
    const t = ok(open(), 0, { type: 'start' });
    const seat = t.hand!.turn!;
    const first = rules.handle(t, seat, 'same-id-1', t.step, { type: 'act', action: { type: 'call' } }, 0, secure);
    expect(rules.handle(first.table, seat, 'same-id-1', t.step, { type: 'act', action: { type: 'call' } }, 0, secure)).toEqual({ table: first.table, refused: null });
    expect(send(first.table, first.table.hand!.turn!, { type: 'act', action: { type: 'check' } }, 0, t.step).refused).toBe('stale');
    expect(send(first.table, seat, { type: 'act', action: { type: 'check' } }).refused).toBe('not-your-turn');
  });

  it('checks or folds for a player out of time', () => {
    const t = ok(open(), 0, { type: 'start' }, 1000);
    const seat = t.hand!.turn!;
    expect(rules.due(t)).toBe(1000 + 20_700);
    expect(rules.tick(t, 21_000, secure)).toBe(t);
    const after = rules.tick(t, 21_700, secure);
    expect(after.hand!.players.find((p) => p.seat === seat)!.folded).toBe(true);
  });

  it('deals the next hand only when the host starts it, however long that takes', () => {
    const { t, now } = finish(ok(open(), 0, { type: 'start' }), 0);
    expect([t.playing, rules.due(t)]).toEqual([false, null]);
    expect(rules.tick(t, now + 86_400_000, secure)).toBe(t);
    expect(rules.view(t, 1, 'CODE', () => true, now)).toMatchObject({ playing: false, ready: true, host: 0 });
    expect(send(t, 1, { type: 'start' }).refused).toBe('not-host');
    const next = ok(t, 0, { type: 'start' }, now);
    expect([next.playing, next.hands]).toEqual([true, 2]);
    expect(send(next, 0, { type: 'start' }).refused).toBe('not-now');
  });

  it('deals newcomers in with the next hand and keeps the chair of someone who leaves until the hand is over', () => {
    let t = ok(open(3), 0, { type: 'start' });
    t = sit(t, 'late');
    expect(t.hand!.players).toHaveLength(3);
    t = ok(t, 0, { type: 'leave' });
    expect([t.seats[0]!.leaving, t.host]).toEqual([true, 1]); // The host's part passes on.
    let now = 0;
    ({ t, now } = finish(t, 0));
    expect(t.seats[0]).toBeNull();
    expect(t.seats[3]!.score).toBe(100);
    t = ok(t, 1, { type: 'start' }, now);
    expect(t.hand!.players.map((p) => p.seat)).toEqual([1, 2, 3]);
    expect(now).toBeGreaterThan(0);
  });

  it('plays on for someone who stays away, but not if they are back in time', () => {
    const start = ok(open(3, null), 0, { type: 'start' });
    const seat = start.hand!.turn!;
    const away = rules.setAway(start, seat, 5000);
    expect(rules.due(away)).toBe(65_000);
    expect(rules.due(rules.setAway(away, seat, null))).toBeNull();
    let t = rules.tick(away, 65_000, secure);
    expect([t.seats[seat]!.auto, t.seats[seat]!.leaving]).toEqual([true, true]);
    t = rules.tick(t, rules.due(t)!, secure);
    expect(t.hand!.players.find((p) => p.seat === seat)!.folded).toBe(true);
    const back = rules.setAway(t, seat, null);
    expect(send(back, seat, { type: 'act', action: { type: 'call' } }).refused).toBe('not-your-turn');
    expect(back.seats[seat]!.leaving).toBe(false);
  });

  it('closes when the last person leaves, even with computer players there', () => {
    let t = ok(ok(open(1), 0, { type: 'bot', seat: 1, level: 1 }), 0, { type: 'start' });
    t = ok(t, 0, { type: 'leave' });
    expect([t.closed, rules.due(t)]).toEqual([true, null]);
    expect(rules.sit(t, 'x', null)).toBeNull();
  });

  it('refills free of charge between hands, and leaves out a player without chips', () => {
    let t = open(3);
    t = { ...t, seats: t.seats.map((s, i) => (s && i === 1 ? { ...s, score: 0 } : s)) };
    const without = ok(t, 0, { type: 'start' });
    expect(without.hand!.players.map((p) => p.seat)).toEqual([0, 2]);
    expect(ok(t, 1, { type: 'refill' }).seats[1]!.score).toBe(100);
    expect(send(t, 0, { type: 'refill' }).refused).toBe('not-now'); // Still has all chips.
  });

  it('shows each player only what they may know', () => {
    const t = ok(open(3), 0, { type: 'start' });
    const text = JSON.stringify(rules.view(t, 1, 'CODE', () => true, 0));
    expect(text).not.toContain('person-');
    expect(text).not.toContain('deck');
    expect(rules.view(t, 1, 'CODE', () => true, 0).hand!.players.filter((p) => p.cards)).toHaveLength(1);
  });

  /** Like finish, with a person in the first chair who checks or folds in time. */
  const playOut = (t: T, now: number) => {
    for (let n = 0; t.playing && n < 300; n++) {
      if (poker.turn(t.hand!) === 0) t = ok(t, 0, { type: 'act', action: poker.basic(t.hand!, 0) }, now);
      else t = rules.tick(t, now = Math.max(now, rules.due(t)!), secure);
    }
    expect(t.playing).toBe(false);
    return { t, now };
  };

  it('computer players of all levels finish many hands and chips are kept', () => {
    let t: T = { ...open(1), options: { ...OPTIONS, refill: false } };
    for (const [i, level] of ([1, 2, 3, 4, 5] as const).entries()) t = ok(t, 0, { type: 'bot', seat: i + 1, level });
    t = ok(t, 0, { type: 'start' });
    let now = 0;
    for (let n = 0; n < 15; n++) {
      ({ t, now } = playOut(t, now));
      expect(t.seats.reduce((a, s) => a + s!.score, 0)).toBe(600);
      const next = send(t, 0, { type: 'start' }, now);
      if (next.refused) break; // The person has no chips left, or everybody else.
      t = next.table;
    }
  });

  it('frees the chair of someone who misses three turns in a row, unless they say they stay', () => {
    let t = ok(open(1, 5), 0, { type: 'bot', seat: 1, level: 1 });
    t = ok(t, 0, { type: 'start' });
    let now = 0;
    for (let n = 0; !t.seats[0]!.leaving && n < 300; n++) {
      if (t.seats[0]!.missed === 2 && n < 200) {
        t = ok(t, 0, { type: 'stay' }, now);
        n = 200;
        expect(t.seats[0]!.missed).toBe(0);
      }
      if (!t.playing) t = ok(t, 0, { type: 'start' }, now); // Missed turns count on over several hands.
      now = Math.max(now, rules.due(t)!);
      t = rules.tick(t, now, secure);
      if (t.closed) break;
    }
    expect(t.closed).toBe(true); // Nobody else was there.
  });

  it('deals no hand past its limit, and goes on when the limit is raised', () => {
    let t = rules.allow(ok(open(1), 0, { type: 'bot', seat: 1, level: 1 }), 1);
    t = ok(t, 0, { type: 'start' });
    let now = 0;
    ({ t, now } = playOut(t, now));
    expect(rules.view(t, 0, 'CODE', () => true, now)).toMatchObject({ ready: false, full: true });
    expect(send(t, 0, { type: 'start' }).refused).toBe('not-now');
    t = rules.allow(t, 1000);
    expect(ok(t, 0, { type: 'start' }, now).hands).toBe(2);
  });

  it('lets computer players refill, but not play on among themselves', () => {
    const t = ok(ok(open(1), 0, { type: 'bot', seat: 1, level: 1 }), 0, { type: 'bot', seat: 2, level: 1 });
    const broke = (seat: number): T => ({ ...t, hands: 1, seats: t.seats.map((s, i) => (s && i === seat ? { ...s, score: 0 } : s)) });
    const ready = (seat: number) => rules.view(rules.allow(broke(seat), 1000), 0, '', () => true, 0).ready;
    expect(rules.allow(broke(1), 1000).seats[1]!.score).toBe(100);
    expect([ready(1), ready(0)]).toEqual([true, false]);
  });

  it('refuses bad settings and messages from the network', () => {
    for (const v of [null, {}, { time: 1, grace: 60, speed: 'fast' }, { time: null, grace: null, speed: 'fast' }, { time: 20, grace: 60, speed: 'warp' }]) expect(readTableSettings(v)).toBeNull();
    const read = (command: unknown) => rules.readMessage(JSON.stringify({ type: 'command', id: 'command-1', version: 0, command }));
    expect(read({ type: 'act', action: { type: 'raise', to: 4, extra: 1 } })).toEqual({ type: 'command', id: 'command-1', version: 0, command: { type: 'act', action: { type: 'raise', to: 4 } } });
    for (const bad of [{ type: 'act' }, { type: 'bot', seat: -1, level: 1 }, { type: 'bot', seat: 1, level: 6 }, { type: 'hold' }, null]) expect(read(bad)).toBeNull();
  });
});
