import { othello } from '@go-sensei/othello';
import { describe, expect, it } from 'vitest';
import { MAX_MATCHES, newRoom, readSettings, roomRules, type Command, type Player, type Room } from '../src/index.ts';

const rules = roomRules(othello);
type R = Room<number>;
let ids = 0;
const send = (room: R, player: Player, command: Command<number>, now = 0) => rules.handle(room, player, `command-${ids++}`, room.version, command, now);
const ok = (room: R, player: Player, command: Command<number>, now = 0): R => {
  const out = send(room, player, command, now);
  expect(out.refused).toBeNull();
  return out.room;
};
const move = (m: number): Command<number> => ({ type: 'move', move: m });
const [D3, C3, C4] = [19, 18, 26];
const open = (first: Player = 0, settings = { time: null as number | null, grace: null as number | null }): R => newRoom(settings, first);

describe('board game rooms', () => {
  it('lets only the side to move play, and only legal moves', () => {
    const room = open();
    expect(send(room, 1, move(D3)).refused).toBe('not-your-turn');
    expect(send(room, 0, move(0)).refused).toBe('illegal');
    const next = ok(room, 0, move(D3));
    expect(next.moves).toEqual([D3]);
    expect(send(next, 0, move(C3)).refused).toBe('not-your-turn');
    expect(rules.view(next, 1, 'X', true, true, 0).you).toBe(1);
    expect(rules.view(open(1), 1, 'X', true, true, 0).you).toBe(0);
  });

  it('plays a repeated command once and refuses one made for an older position', () => {
    const room = open();
    const first = rules.handle(room, 0, 'same-id-1', 0, move(D3), 0);
    expect(rules.handle(first.room, 0, 'same-id-1', 0, move(D3), 0)).toEqual({ room: first.room, refused: null });
    expect(rules.handle(first.room, 1, 'other-id-1', 0, move(C3), 0).refused).toBe('stale');
  });

  it('takes back a move only with consent, back to the asker’s turn', () => {
    let room = ok(ok(open(), 0, move(D3)), 1, move(C3));
    room = ok(room, 0, { type: 'offer', what: 'undo' });
    expect(send(room, 0, { type: 'answer', yes: true }).refused).toBe('not-now');
    expect(ok(room, 1, { type: 'answer', yes: false }).moves).toHaveLength(2);
    expect(ok(room, 1, { type: 'answer', yes: true }).moves).toEqual([]);
    expect(send(open(), 0, { type: 'offer', what: 'undo' }).refused).toBe('not-now');
  });

  it('resigns, then plays a rematch with sides swapped and a fresh game', () => {
    let room = ok(open(0, { time: 60, grace: null }), 1, { type: 'resign' }, 5_000);
    expect(room.result).toEqual({ winner: 0, reason: 'resign' });
    expect(send(room, 0, move(D3)).refused).toBe('finished');
    room = ok(ok(room, 0, { type: 'offer', what: 'rematch' }), 1, { type: 'answer', yes: true }, 9_000);
    expect(room).toMatchObject({ match: 2, first: 1, moves: [], result: null, clock: { left: [60_000, 60_000], since: null }, startedAt: 9_000 });
    expect(send(room, 0, move(D3)).refused).toBe('not-your-turn');
    expect(send({ ...room, result: { winner: 0, reason: 'resign' }, match: MAX_MATCHES }, 0, { type: 'offer', what: 'rematch' }).refused).toBe('not-now');
  });

  it('charges time after both first turns, and ends the game when it runs out', () => {
    let room = ok(open(0, { time: 60, grace: null }), 0, move(D3), 100_000);
    expect(rules.deadline(room)).toBeNull();
    room = ok(room, 1, move(C3), 200_000);
    expect(rules.deadline(room)).toBe(260_500); // Half a second for the move to travel.
    room = ok(room, 0, move(C4), 210_500);
    expect(room.clock).toEqual({ left: [50_000, 60_000], since: 211_000 });
    expect(rules.expire(room, 270_999)).toBe(room);
    expect(rules.expire(room, 271_000)).toMatchObject({ result: { winner: 0, reason: 'time' }, clock: { left: [50_000, 0], since: null } });
    expect(send(room, 1, move(0), 280_000)).toMatchObject({ refused: 'finished', room: { result: { reason: 'time' } } });
  });

  it('stops the clock during an agreed pause and refuses moves', () => {
    let room = open(0, { time: 60, grace: null });
    room = ok(ok(room, 0, move(D3), 0), 1, move(C3), 0);
    room = ok(ok(room, 0, { type: 'offer', what: 'pause' }, 1_000), 1, { type: 'answer', yes: true }, 10_500);
    expect(room).toMatchObject({ paused: true, clock: { left: [50_000, 60_000], since: null } });
    expect(send(room, 0, move(C4), 11_000).refused).toBe('not-now');
    room = ok(room, 1, { type: 'resume' }, 500_000);
    expect(room).toMatchObject({ paused: false, clock: { left: [50_000, 60_000], since: 500_500 } });
  });

  it('lets a player claim the game only after the other was away for the agreed time', () => {
    const room: R = { ...open(0, { time: null, grace: 60 }), away: [null, 1_000] };
    expect(send(room, 0, { type: 'claim' }, 60_999).refused).toBe('not-now');
    expect(send(room, 1, { type: 'claim' }, 90_000).refused).toBe('not-now');
    expect(ok(room, 0, { type: 'claim' }, 61_000).result).toEqual({ winner: 0, reason: 'left' });
    expect(send({ ...room, settings: { time: null, grace: null } }, 0, { type: 'claim' }, 9e9).refused).toBe('not-now');
  });

  it('never sends the other player’s identity or command ids, and reads only known messages', () => {
    const view = rules.view(ok(open(), 0, move(D3)), 1, 'CODE', true, false, 0);
    expect(Object.keys(view).sort()).toEqual(['awayFor', 'clock', 'code', 'duration', 'match', 'moves', 'offer', 'paused', 'present', 'result', 'seated', 'settings', 'version', 'you']);
    const read = (command: unknown) => rules.readMessage(JSON.stringify({ type: 'command', id: 'abcdefgh', version: 0, command }));
    expect(read({ type: 'move', move: 19, extra: 1 })).toEqual({ type: 'command', id: 'abcdefgh', version: 0, command: { type: 'move', move: 19 } });
    for (const bad of [{ type: 'move', move: 64 }, { type: 'win' }, { type: 'offer', what: 'dance' }, null]) expect(read(bad)).toBeNull();
    expect(rules.readMessage('x'.repeat(2_000))).toBeNull();
    expect([{ time: 0, grace: null }, { time: null }, { time: 1.5, grace: null }, null].map(readSettings)).toEqual([null, null, null, null]);
  });
});
