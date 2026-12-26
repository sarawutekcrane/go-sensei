import { describe, expect, it } from 'vitest';
import type { Color, GameConfig } from '@go-sensei/rules';
import { clockView, deadline, expire, handle, matchedRoom, newRoom, parseConfig, parseMessage, stateOf, type Command, type Room } from '../src/index.ts';

const config: GameConfig = { size: 9, rules: 'chinese', komi: 7.5, handicap: 0 };
let next = 0;
const send = (room: Room, color: Color, command: Command, version = room.version, id = `command-${next++}`, now = 0) => handle(room, color, id, version, command, now);
/** Applies commands that must all be accepted. */
const run = (room: Room, ...list: [Color, Command][]) => list.reduce((r, [c, cmd]) => {
  const out = send(r, c, cmd);
  expect(out.refused).toBeNull();
  return out.room;
}, room);
const at = (x: number, y: number): Command => ({ type: 'play', x, y });
const PASS: Command = { type: 'pass' };

describe('online room', () => {
  it('refuses moves out of turn, illegal moves and moves for an older position', () => {
    const room = run(newRoom(config), ['B', at(4, 4)]);
    expect(send(room, 'B', at(3, 3))).toEqual({ room, refused: 'not-your-turn' });
    expect(send(room, 'W', at(4, 4))).toEqual({ room, refused: 'illegal' });
    expect(send(room, 'W', at(12, 4))).toEqual({ room, refused: 'illegal' });
    expect(send(room, 'W', at(3, 3), 0)).toEqual({ room, refused: 'stale' });
    expect(send(room, 'W', { type: 'accept' }).refused).toBe('not-now');
  });

  it('plays a repeated command only once', () => {
    const first = send(newRoom(config), 'B', at(4, 4), 0, 'same-command');
    const again = send(first.room, 'B', at(4, 4), 0, 'same-command');
    expect(again).toEqual({ room: first.room, refused: null });
    expect(again.room.actions).toHaveLength(1);
  });

  it('finishes only when both players accept the same marks', () => {
    let room = run(newRoom(config), ['B', at(4, 4)], ['W', at(0, 0)], ['B', PASS], ['W', PASS], ['B', { type: 'mark', kind: 'dead', point: 0 }], ['B', { type: 'accept' }]);
    expect(room.result).toBeNull();
    // White changes the marks, which withdraws Black's agreement.
    room = run(room, ['W', { type: 'mark', kind: 'dead', point: 0 }], ['W', { type: 'accept' }]);
    expect(room).toMatchObject({ accepted: { B: false, W: true }, result: null });
    room = run(room, ['B', { type: 'mark', kind: 'dead', point: 0 }], ['B', { type: 'accept' }], ['W', { type: 'accept' }]);
    expect(room.result).toEqual({ kind: 'score', winner: 'B', margin: 73.5, marks: { dead: [0], seki: [] } });
    expect(send(room, 'W', { type: 'resign' }).refused).toBe('finished');
  });

  it('lets either player reject the count and play on', () => {
    const room = run(newRoom(config), ['B', PASS], ['W', PASS], ['W', { type: 'resume' }]);
    expect(stateOf(room)).toMatchObject({ phase: 'play', toPlay: 'B' });
  });

  it('takes back a move only with consent, up to the asking player’s own turn', () => {
    const played = run(newRoom(config), ['B', at(4, 4)], ['W', at(2, 2)]);
    expect(send(run(played, ['B', { type: 'offer', what: 'undo' }]), 'B', { type: 'answer', yes: true }).refused).toBe('not-now');
    const both = run(played, ['B', { type: 'offer', what: 'undo' }], ['W', { type: 'answer', yes: true }]);
    expect(both).toMatchObject({ actions: [], offer: null });
    expect(run(played, ['W', { type: 'offer', what: 'undo' }], ['B', { type: 'answer', yes: true }]).actions).toHaveLength(1);
    expect(run(played, ['W', { type: 'offer', what: 'undo' }], ['B', { type: 'answer', yes: false }])).toMatchObject({ actions: played.actions, offer: null });
    expect(send(run(newRoom(config), ['B', at(4, 4)]), 'W', { type: 'offer', what: 'undo' }).refused).toBe('not-now');
  });

  it('drops an unanswered offer when play goes on, and accepts a late resignation', () => {
    const room = run(newRoom(config), ['B', at(4, 4)], ['B', { type: 'offer', what: 'undo' }], ['W', at(2, 2)]);
    expect(room.offer).toBeNull();
    expect(send(room, 'W', { type: 'resign' }, 0).room.result).toEqual({ kind: 'resign', winner: 'B' });
    expect(send(room, 'B', { type: 'offer', what: 'no-result' }).refused).toBe('not-now');
  });
});

describe('timed room', () => {
  const timed = { ...config, time: { main: 60, periods: 2, period: 10 } };
  const at0 = run(newRoom(timed), ['B', at(4, 4)]);
  const step = (room: Room, color: Color, command: Command, now: number) => {
    const out = send(room, color, command, room.version, undefined, now);
    expect(out.refused).toBeNull();
    return out.room;
  };

  it('starts after each player’s first move and charges the player to move', () => {
    expect(deadline(newRoom(timed))).toBeNull();
    expect(deadline(at0)).toBeNull();
    const two = step(at0, 'W', at(0, 0), 5_000); // Black's turn starts at 5.5 s, once the move has arrived.
    expect(deadline(two)).toBe(85_500);
    expect(clockView(two, 5_100)).toMatchObject({ spent: 0, running: true });
    expect(clockView(two, 8_500)).toMatchObject({ spent: 3_000, running: true });
    const three = step(two, 'B', at(1, 1), 25_500);
    expect(three.clock).toMatchObject({ B: { main: 40_000, periods: 2 }, W: { main: 60_000, periods: 2 }, since: 26_000 });
    expect(clockView(newRoom(config), 0)).toBeUndefined();
  });

  it('ends the game when the time runs out, whoever asks and whatever they send', () => {
    const two = step(at0, 'W', at(0, 0), 5_000);
    expect(expire(two, 85_499)).toBe(two);
    expect(expire(two, 85_500)).toMatchObject({ result: { kind: 'time', winner: 'W' }, version: two.version + 1 });
    const late = send(two, 'B', at(1, 1), two.version, undefined, 85_500);
    expect(late).toMatchObject({ refused: 'finished', room: { result: { kind: 'time', winner: 'W' } } });
    expect(late.room.actions).toHaveLength(2);
    expect(deadline(late.room)).toBeNull();
    expect(send(two, 'W', { type: 'resign' }, 0, undefined, 85_500).room.result).toEqual({ kind: 'time', winner: 'W' });
  });

  it('stops while counting, runs again after a dispute, and does not charge for allowing an undo', () => {
    const two = step(at0, 'W', at(0, 0), 5_000);
    const counting = step(step(two, 'B', PASS, 10_500), 'W', PASS, 12_000);
    expect(deadline(counting)).toBeNull();
    expect(deadline(step(counting, 'W', { type: 'resume' }, 900_000))).toBe(900_500 + 55_000 + 20_000);
    const three = step(two, 'B', at(1, 1), 10_500);
    const back = step(step(three, 'B', { type: 'offer', what: 'undo' }, 12_000), 'W', { type: 'answer', yes: true }, 40_000);
    expect(back.clock).toMatchObject({ B: { main: 55_000 }, W: { main: 60_000 }, since: 40_500 });
  });
});

describe('untrusted input', () => {
  it('checks the time limit', () => {
    const time = { main: 600, periods: 3, period: 30 };
    expect(parseConfig({ ...config, time: { ...time, extra: 1 } })).toEqual({ ...config, time });
    expect(parseConfig({ ...config, time: { main: 60, periods: 0, period: 0 } })).not.toBeNull();
    for (const bad of [null, 5, {}, { ...time, main: -1 }, { ...time, main: 1.5 }, { ...time, main: 1e9 }, { ...time, periods: 0 }, { ...time, period: 0 }, { main: 0, periods: 0, period: 0 }]) expect(parseConfig({ ...config, time: bad })).toBeNull();
  });

  it('checks settings', () => {
    expect(parseConfig({ ...config, extra: 1 })).toEqual(config);
    for (const bad of [null, {}, { ...config, size: 10 }, { ...config, rules: 'aga' }, { ...config, komi: 7.3 }, { ...config, komi: 1e9 }, { ...config, komi: NaN }, { ...config, handicap: 1 }, { ...config, handicap: 40 }, { ...config, handicap: '2' }]) expect(parseConfig(bad)).toBeNull();
  });

  it('checks messages', () => {
    const ok = { type: 'command', id: 'abcdefgh', version: 3, command: { type: 'play', x: 1, y: 2 } };
    expect(parseMessage(JSON.stringify({ ...ok, command: { ...ok.command, color: 'W' } }))).toEqual(ok);
    for (const bad of ['', '{', 'null', '[]', JSON.stringify({ type: 'hello', token: 'short' }), JSON.stringify({ ...ok, id: 'x' }), JSON.stringify({ ...ok, version: -1 }),
      JSON.stringify({ ...ok, command: { type: 'play', x: -1, y: 0 } }), JSON.stringify({ ...ok, command: { type: 'mark', kind: 'dead', point: 361 } }), JSON.stringify({ ...ok, command: { type: 'win' } }), `"${'x'.repeat(2000)}"`]) expect(parseMessage(bad)).toBeNull();
  });
});

describe('matched games', () => {
  const HERE = { B: null, W: null };
  const arrived = (ranked: boolean): Room => { const r = matchedRoom(ranked, 0); return { ...r, matched: { ...r.matched!, away: HERE } }; };

  it('rated games run on time from the start, and refuse taking back moves', () => {
    const room = arrived(true);
    expect(deadline(room)).toBe(610_000);
    expect(expire(room, 610_000).result).toEqual({ kind: 'time', winner: 'W' });
    const moved = send(room, 'B', at(4, 4), 0, undefined, 20_000).room;
    expect(moved.clock).toMatchObject({ B: { main: 590_000 } });
    expect(deadline(moved)).toBeGreaterThan(600_000);
    expect(send(moved, 'B', { type: 'offer', what: 'undo' }).refused).toBe('not-now');
    const casual = run(arrived(false), ['B', at(4, 4)]);
    expect(deadline(casual)).toBeNull();
    expect(send(casual, 'B', { type: 'offer', what: 'undo' }).refused).toBeNull();
  });

  it('a player who stays away for a minute loses to a claim, in matched games only', () => {
    const room: Room = { ...arrived(true), matched: { ranked: true, away: { B: null, W: 5_000 }, asked: null } };
    expect(send(room, 'B', { type: 'claim' }, 0, undefined, 64_000).refused).toBe('not-now');
    expect(send(room, 'W', { type: 'claim' }, 0, undefined, 65_000).refused).toBe('not-now');
    expect(send(room, 'B', { type: 'claim' }, 0, undefined, 65_000).room.result).toEqual({ kind: 'left', winner: 'B' });
    expect(send(newRoom(config), 'B', { type: 'claim' }, 0, undefined, 1e9).refused).toBe('not-now');
  });

  it('nobody can hold up the end by not answering an agreed score', () => {
    const counting = run(arrived(true), ['B', PASS], ['W', PASS]);
    expect(deadline(counting)).toBeNull();
    const asked = send(counting, 'W', { type: 'accept' }, undefined, undefined, 1_000).room;
    expect(deadline(asked)).toBe(121_000);
    expect(expire(asked, 121_000).result).toEqual({ kind: 'time', winner: 'W' });
    // Changing the marks or playing on is an answer.
    expect(deadline(send(asked, 'B', { type: 'accept' }).room)).toBeNull();
    const on = send(asked, 'B', { type: 'resume' }, undefined, undefined, 2_000).room;
    expect(on.matched!.asked).toBeNull();
    expect(on.clock!.since).not.toBeNull();
  });
});
