import { describe, expect, it } from 'vitest';
import type { Color, GameConfig } from '@go-sensei/rules';
import { handle, newRoom, parseConfig, parseMessage, stateOf, type Command, type Room } from '../src/index.ts';

const config: GameConfig = { size: 9, rules: 'chinese', komi: 7.5, handicap: 0 };
let next = 0;
const send = (room: Room, color: Color, command: Command, version = room.version, id = `command-${next++}`) => handle(room, color, id, version, command);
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

describe('coaching in an online game', () => {
  const ask: Command = { type: 'offer', what: 'coach' };
  it('starts only when the other player agrees, and either player ends it', () => {
    const asked = run(newRoom(config), ['W', ask]);
    expect(asked.coach).toBe(false);
    expect(send(asked, 'W', { type: 'answer', yes: true }).refused).toBe('not-now');
    expect(run(asked, ['B', { type: 'answer', yes: false }]).coach).toBe(false);
    const on = run(asked, ['B', { type: 'answer', yes: true }]);
    expect(on.coach).toBe(true);
    expect(run(on, ['B', at(4, 4)]).coach).toBe(true);
    expect(run(on, ['W', { type: 'coach-off' }]).coach).toBe(false);
    expect(send(asked, 'W', { type: 'coach-off' }).refused).toBe('not-now');
  });
  it('lapses when the request is not answered before the next move', () => {
    const room = run(newRoom(config), ['W', ask], ['B', at(4, 4)]);
    expect(room).toMatchObject({ coach: false, offer: null });
  });
});

describe('untrusted input', () => {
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
