import { other, outOfTime, positions, undoLength, type BoardGame, type Result, type Side } from './game.ts';

/** A person in the room: 0 made the room, 1 joined. They swap sides on a rematch. */
export type Player = 0 | 1;
export const rival = (p: Player): Player => (p === 0 ? 1 : 0);

export interface RoomSettings {
  /** Seconds each side has for the whole game, or null for no clock. */
  time: number | null;
  /** Seconds a player may be disconnected before the other may end the game, or null to wait without limit. */
  grace: number | null;
  /** A rated game between members, made by the matchmaker. No undo, pause or rematch, and the clock runs from the start. */
  ranked?: true;
}

/** What a player may know about the other one. Only a member has an id; a nickname alone says nothing about who someone is. */
export interface Person { id: string | null; name: string; rating: number | null }

export type OfferKind = 'undo' | 'pause' | 'rematch' | 'draw';

export type Command<M> =
  | { type: 'move'; move: M }
  | { type: 'resign' }
  /** Asks the other player for something that needs their consent. */
  | { type: 'offer'; what: OfferKind }
  | { type: 'answer'; yes: boolean }
  /** Ends an agreed pause. */
  | { type: 'resume' }
  /** Ends the game because the other player has been away longer than agreed. */
  | { type: 'claim' };

export type Refusal = 'stale' | 'waiting' | 'finished' | 'not-your-turn' | 'illegal' | 'not-now';

export interface Room<M> {
  settings: RoomSettings;
  /** Counts the games played in this room, from 1. */
  match: number;
  /** Who has the first side in this game. */
  first: Player;
  moves: readonly M[];
  /** Grows with every change, so a command made for an older position is recognised. */
  version: number;
  offer: { what: OfferKind; by: Player } | null;
  paused: boolean;
  result: Result | null;
  /** Ids of recent commands: a repeated command after a reconnect is acknowledged, not played twice. */
  recent: readonly string[];
  /** Milliseconds left for each side. `since` is when the running turn began on the server's clock. */
  clock: { left: readonly [number, number]; since: number | null } | null;
  /** When each player's last connection closed. */
  away: readonly [number | null, number | null];
  startedAt: number | null;
  endedAt: number | null;
}

export interface RoomView<M> {
  code: string;
  settings: RoomSettings;
  match: number;
  /** This player's side in the current game. */
  you: Side;
  moves: readonly M[];
  version: number;
  offer: { what: OfferKind; mine: boolean } | null;
  paused: boolean;
  result: Result | null;
  seated: boolean;
  present: boolean;
  /** How long the other player has been away, as of sending. */
  awayFor: number | null;
  /** `spent` is as of sending, so the players' device clocks do not have to agree with the server's. */
  clock: { left: readonly [number, number]; spent: number; running: boolean } | null;
  /** Milliseconds from the start to the end of a finished game. */
  duration: number | null;
  /** This player's own name in the room; it stays when the nickname is changed later. */
  me?: string | null;
  /** The other player, if they gave a name. */
  rival?: Person | null;
  /** How this player's rating changed, once a ranked game is recorded. */
  change?: number | null;
}

export type ClientMessage<M> = { type: 'hello'; token: string } | { type: 'command'; id: string; version: number; command: Command<M> };
export type ServerMessage<M> =
  | { type: 'room'; room: RoomView<M> }
  | { type: 'done'; id: string }
  | { type: 'refused'; id: string; reason: Refusal };

const RECENT = 40;
/** A turn starts this late, because the previous move still has to travel to the player. */
const TRAVEL = 500;
/** Keeps one room from using the free plan's daily writes without end. */
export const MAX_MATCHES = 20;
export const TIMES = [60, 180, 300, 600, 900, 1800, 3600] as const;
export const GRACES = [60, 180, 300, 600] as const;

const freshClock = ({ time }: RoomSettings): Room<never>['clock'] => (time === null ? null : { left: [time * 1000, time * 1000], since: null });

export const newRoom = (settings: RoomSettings, first: Player): Room<never> => ({
  settings, match: 1, first, moves: [], version: 0, offer: null, paused: false, result: null, recent: [], clock: freshClock(settings), away: [null, null], startedAt: null, endedAt: null,
});

/** Time for both players' apps to open a room that the matchmaker made. */
const ARRIVAL = 10_000;

/** A room for two players who were just matched. Both count as away until they connect. */
export function matchedRoom(settings: RoomSettings, first: Player, now: number): Room<never> {
  const room = newRoom(settings, first);
  return { ...room, startedAt: now, away: [now, now], clock: room.clock && { ...room.clock, since: settings.ranked ? now + ARRIVAL : null } };
}

export const sideOf = (room: Pick<Room<unknown>, 'first'>, player: Player): Side => (player === room.first ? 0 : 1);

/** The rules of a room for one game. */
export function roomRules<S, M>(game: BoardGame<S, M>) {
  /** Replaying a long game for each command is wasted work, so positions are kept per move list. */
  const cache = new WeakMap<readonly M[], S[]>();
  const statesOf = (moves: readonly M[]): S[] => {
    let s = cache.get(moves);
    if (!s) {
      s = positions(game, moves);
      cache.set(moves, s);
    }
    return s;
  };
  const stateOf = (room: Room<M>): S => statesOf(room.moves).at(-1)!;

  /** Each side's first turn is free, so nobody loses time before they have arrived. Ranked games have a set start instead. */
  const timed = (room: Room<M>) => !!room.clock && !room.result && !room.paused && (!!room.settings.ranked || room.moves.length >= 2);

  type Change = Partial<Room<M>> | Refusal;
  function run(room: Room<M>, player: Player, command: Command<M>, now: number): Change {
    const side = sideOf(room, player);
    if (room.result && command.type !== 'offer' && command.type !== 'answer') return 'finished';
    switch (command.type) {
      case 'move': {
        if (room.paused) return 'not-now';
        const states = statesOf(room.moves);
        const state = states.at(-1)!;
        if (game.turn(state) !== side) return 'not-your-turn';
        const next = game.play(state, command.move);
        if (!next) return 'illegal';
        const moves = [...room.moves, command.move];
        cache.set(moves, [...states, next]);
        return { moves, offer: null, result: game.outcome(next) };
      }
      case 'resign':
        return { offer: null, paused: false, result: { winner: other(side), reason: 'resign' } };
      case 'offer': {
        if (room.offer || (room.settings.ranked && command.what !== 'draw')) return 'not-now';
        const possible = command.what === 'rematch' ? !!room.result && room.match < MAX_MATCHES
          : command.what === 'draw' ? !!game.drawOffers && !room.result && !room.paused && room.moves.length > 1
          : !room.result && !room.paused && (command.what === 'pause' || undoLength(game, statesOf(room.moves), side) !== null);
        return possible ? { offer: { what: command.what, by: player } } : 'not-now';
      }
      case 'answer': {
        const { offer } = room;
        if (!offer || offer.by === player) return 'not-now';
        if (!command.yes) return { offer: null };
        if (offer.what === 'draw') return { offer: null, result: { winner: null, reason: 'agreed' } };
        if (offer.what === 'pause') return { offer: null, paused: true };
        if (offer.what === 'rematch') return { offer: null, match: room.match + 1, first: rival(room.first), moves: [], result: null, paused: false, clock: freshClock(room.settings), startedAt: now, endedAt: null };
        const length = undoLength(game, statesOf(room.moves), sideOf(room, offer.by));
        return length === null ? 'not-now' : { offer: null, moves: room.moves.slice(0, length) };
      }
      case 'resume':
        return room.paused ? { paused: false } : 'not-now';
      case 'claim': {
        const { grace } = room.settings;
        const since = room.away[rival(player)];
        if (grace === null || since === null || room.paused || now - since < grace * 1000) return 'not-now';
        return { offer: null, result: { winner: side, reason: 'left' } };
      }
    }
  }

  /** When the side to move loses on time, or null while no clock runs. */
  function deadline(room: Room<M>): number | null {
    return room.clock?.since == null ? null : room.clock.since + room.clock.left[game.turn(stateOf(room))];
  }

  /** Ends the game if the side to move has run out of time; otherwise returns the same room. */
  function expire(room: Room<M>, now: number): Room<M> {
    const due = deadline(room);
    if (due === null || now < due) return room;
    const state = stateOf(room);
    const loser = game.turn(state);
    const left: [number, number] = [...room.clock!.left];
    left[loser] = 0;
    return { ...room, offer: null, clock: { left, since: null }, result: outOfTime(game, state), version: room.version + 1, endedAt: now };
  }

  /** Charges the time used and sets when the next turn starts. */
  function turnClock(before: Room<M>, after: Room<M>, command: Command<M>, now: number): Room<M> {
    if (!before.clock || after.match !== before.match) return after;
    const moved = after.moves !== before.moves;
    if (!moved && after.paused === before.paused && !after.result) return after;
    const left: [number, number] = [...before.clock.left];
    // Agreeing to the other player's request to take back a move costs the side to move nothing.
    if (before.clock.since !== null && !(command.type === 'answer' && moved)) {
      const turn = game.turn(stateOf(before));
      left[turn] = Math.max(1, left[turn] - Math.max(0, now - before.clock.since));
    }
    return { ...after, clock: { left, since: timed(after) ? now + TRAVEL : null } };
  }

  /** Applies one command from a player. The returned room is unchanged when it is refused. */
  function handle(room: Room<M>, player: Player, id: string, version: number, command: Command<M>, now: number): { room: Room<M>; refused: Refusal | null } {
    if (room.recent.includes(id)) return { room, refused: null };
    const current = expire(room, now);
    if (current !== room) return { room: current, refused: 'finished' };
    // Resigning never depends on the position, so a late one still counts.
    if (version !== room.version && command.type !== 'resign') return { room, refused: 'stale' };
    const change = run(room, player, command, now);
    if (typeof change === 'string') return { room, refused: change };
    const next: Room<M> = { ...room, ...change, version: room.version + 1, recent: [...room.recent, id].slice(-RECENT) };
    if (next.result && !room.result) next.endedAt = now;
    return { room: turnClock(room, next, command, now), refused: null };
  }

  function view(room: Room<M>, player: Player, code: string, seated: boolean, present: boolean, now: number): RoomView<M> {
    const { settings, match, moves, version, offer, paused, result, clock, startedAt, endedAt } = room;
    const left = room.away[rival(player)];
    return {
      code, settings, match, you: sideOf(room, player), moves, version, paused, result, seated, present,
      offer: offer && { what: offer.what, mine: offer.by === player },
      awayFor: present || left === null ? null : Math.max(0, now - left),
      clock: clock && { left: clock.left, spent: clock.since === null ? 0 : Math.max(0, now - clock.since), running: clock.since !== null },
      duration: startedAt !== null && endedAt !== null ? endedAt - startedAt : null,
    };
  }

  /** Reads a message from an untrusted client; anything unexpected gives null. */
  function readMessage(text: unknown): ClientMessage<M> | null {
    if (typeof text !== 'string' || text.length > 1_000) return null;
    let v: unknown;
    try {
      v = JSON.parse(text);
    } catch {
      return null;
    }
    if (!isObject(v)) return null;
    if (v.type === 'hello') return typeof v.token === 'string' ? { type: 'hello', token: v.token } : null;
    if (v.type !== 'command' || typeof v.id !== 'string' || !/^[\w-]{8,64}$/.test(v.id) || !Number.isInteger(v.version)) return null;
    const command = readCommand(v.command);
    return command && { type: 'command', id: v.id, version: v.version as number, command };
  }

  function readCommand(v: unknown): Command<M> | null {
    if (!isObject(v)) return null;
    switch (v.type) {
      case 'move': {
        const move = game.readMove(v.move);
        return move === null ? null : { type: 'move', move };
      }
      case 'resign': case 'resume': case 'claim': return { type: v.type };
      case 'offer': return v.what === 'undo' || v.what === 'pause' || v.what === 'draw' || v.what === 'rematch' ? { type: 'offer', what: v.what } : null;
      case 'answer': return typeof v.yes === 'boolean' ? { type: 'answer', yes: v.yes } : null;
      default: return null;
    }
  }

  return { handle, expire, deadline, view, readMessage };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Checks room settings from an untrusted client. */
export function readSettings(v: unknown): RoomSettings | null {
  if (!isObject(v)) return null;
  const { time, grace } = v;
  const seconds = (n: unknown): n is number | null => n === null || (Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 10_800);
  return seconds(time) && seconds(grace) ? { time, grace } : null;
}
