import {
  IllegalMoveError, NO_MARKS, expandChains, isTimed, maxHandicap, newClock, opponent, pass, play, replay, resume, score, spendTime, turnLimit, undo, withTime,
  type Action, type Clock, type Color, type GameConfig, type GameState, type Marks, type TimeControl,
} from '@go-sensei/rules';

export type OnlineResult =
  | { kind: 'score'; winner: Color | null; margin: number; marks: Marks }
  | { kind: 'resign'; winner: Color }
  | { kind: 'time'; winner: Color }
  /** The other player stayed away from a matched game. */
  | { kind: 'left'; winner: Color }
  | { kind: 'no-result'; winner: null };

/** What one player asks for. The server derives the colour from the player's seat, never from the message. */
export type Command =
  | { type: 'play'; x: number; y: number }
  | { type: 'pass' }
  | { type: 'resign' }
  /** Marks or unmarks a whole chain while counting. */
  | { type: 'mark'; kind: 'dead' | 'seki'; point: number }
  | { type: 'accept' }
  | { type: 'resume' }
  /** Asks the other player for something that needs their consent. */
  | { type: 'offer'; what: OfferKind }
  | { type: 'answer'; yes: boolean }
  /** Ends a matched game because the other player has been away for too long. */
  | { type: 'claim' };

export type OfferKind = 'undo' | 'no-result';

export interface Room {
  config: GameConfig;
  actions: readonly Action[];
  /** Grows with every change, so a command made for an older position is recognised. */
  version: number;
  marks: Marks;
  accepted: { B: boolean; W: boolean };
  offer: { what: OfferKind; by: Color } | null;
  result: OnlineResult | null;
  /** Ids of recent commands: a repeated command after a reconnect is acknowledged, not played twice. */
  recent: readonly string[];
  /** Only in timed games. `since` is when the current turn began on the server's clock, null while it is stopped. */
  clock?: Clock & { since: number | null };
  /** Only in rooms that the matchmaker made. */
  matched?: Matched;
}

export interface Matched {
  /** Rated: no undo, and the clock runs from the start. */
  ranked: boolean;
  /** When each player's last connection closed. */
  away: { B: number | null; W: number | null };
  /** Since when one player waits for the other to agree to the score. */
  asked: number | null;
}

export type Refusal = 'stale' | 'waiting' | 'finished' | 'not-your-turn' | 'illegal' | 'not-now';

export interface RoomView {
  code: string;
  config: GameConfig;
  actions: readonly Action[];
  version: number;
  marks: Marks;
  accepted: { B: boolean; W: boolean };
  offer: Room['offer'];
  result: OnlineResult | null;
  you: Color;
  /** Whether each seat is taken, and whether that player is connected now. */
  seated: { B: boolean; W: boolean };
  present: { B: boolean; W: boolean };
  /** `spent` is as of sending, so the player's device clock does not have to agree with the server's. */
  clock?: Clock & { running: boolean };
  /** Only in matched games. `awayFor` is how long the other player has been away, and `waited` how long an agreed score has been waiting. */
  matched?: { ranked: boolean; awayFor: number | null; waited: number | null };
  /** This player's own name in the room. */
  me?: string | null;
  /** The other player, if they gave a name. */
  rival?: { id: string | null; name: string; rating: number | null } | null;
  /** How this player's rating changed, once a ranked game is recorded. */
  change?: number | null;
}

/** Every matched game is played like this, so that ratings compare the same thing. */
export const MATCHED_GO: GameConfig = { size: 9, rules: 'chinese', komi: 7.5, handicap: 0, time: { main: 600, periods: 0, period: 0 } };
/** How long a player of a matched game may be away, and may leave an agreed score unanswered. */
export const AWAY = 60_000;
export const ANSWER = 120_000;
/** Time for both players' apps to open the room. */
const ARRIVAL = 10_000;

/** A room for two players who were just matched. Both count as away until they connect. */
export function matchedRoom(ranked: boolean, now: number): Room {
  const room = newRoom(MATCHED_GO);
  return { ...room, matched: { ranked, away: { B: now, W: now }, asked: null }, clock: { ...room.clock!, since: ranked ? now + ARRIVAL : null } };
}

export type ClientMessage =
  | { type: 'hello'; token: string }
  | { type: 'command'; id: string; version: number; command: Command };

export type ServerMessage =
  | { type: 'room'; room: RoomView }
  | { type: 'done'; id: string }
  | { type: 'refused'; id: string; reason: Refusal };

/** Close codes the client must not retry after. */
export const CLOSE_DENIED = 4001;
export const CLOSE_GONE = 4004;
export const CLOSE_TOO_FAST = 4008;

export const CODE = /^[A-HJ-NP-Z2-9]{10}$/;
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const RECENT = 40;

export const newRoom = (config: GameConfig): Room => ({
  config, actions: [], version: 0, marks: NO_MARKS, accepted: { B: false, W: false }, offer: null, result: null, recent: [],
  ...(config.time && { clock: { ...newClock(config.time), since: null } }),
});

/** Replaying a long game for each command is wasted work, so the last position is kept per action list. */
const states = new WeakMap<readonly Action[], GameState>();
export function stateOf(room: Pick<Room, 'config' | 'actions'>): GameState {
  let s = states.get(room.actions);
  if (!s) {
    s = replay(room.config, room.actions);
    states.set(room.actions, s);
  }
  return s;
}

/** The game after taking back everything since this player's last turn, or null if there is none. */
export function undoFor(state: GameState, color: Color): GameState | null {
  if (state.phase !== 'play') return null;
  let s = state;
  while (s.actions.length > 0) {
    const last = s.actions[s.actions.length - 1]!;
    if (last.type === 'resume') return null; // A settled scoring dispute is not reopened.
    s = undo(s);
    if (last.color === color) return s;
  }
  return null;
}

type Outcome = Partial<Room> | Refusal;
const CLEAR = { marks: NO_MARKS, accepted: { B: false, W: false }, offer: null };
const advance = (s: GameState): Partial<Room> => {
  states.set(s.actions, s);
  return { ...CLEAR, actions: s.actions };
};

function run(room: Room, color: Color, command: Command, now: number): Outcome {
  const state = stateOf(room);
  switch (command.type) {
    case 'play':
    case 'pass':
      if (state.phase !== 'play') return 'not-now';
      if (state.toPlay !== color) return 'not-your-turn';
      try {
        return advance(command.type === 'pass' ? pass(state) : play(state, command.x, command.y));
      } catch (e) {
        if (e instanceof IllegalMoveError) return 'illegal';
        throw e;
      }
    case 'resign':
      return { ...CLEAR, result: { kind: 'resign', winner: opponent(color) } };
    case 'mark': {
      if (state.phase !== 'scoring' || (command.kind === 'seki' && room.config.rules !== 'japanese')) return 'not-now';
      const chain = expandChains(state, [command.point]);
      if (chain.size === 0) return 'illegal';
      const other = command.kind === 'dead' ? 'seki' : 'dead';
      const without = (list: readonly number[]) => list.filter((p) => !chain.has(p));
      const had = room.marks[command.kind].includes(command.point);
      const marks = { ...room.marks, [other]: without(room.marks[other]), [command.kind]: had ? without(room.marks[command.kind]) : [...room.marks[command.kind], ...chain] };
      return { marks, accepted: { B: false, W: false } }; // Any change needs fresh agreement from both sides.
    }
    case 'accept': {
      if (state.phase !== 'scoring') return 'not-now';
      const accepted = { ...room.accepted, [color]: true };
      if (!accepted.B || !accepted.W) return { accepted };
      const { winner, margin } = score(state, room.marks);
      return { accepted, offer: null, result: { kind: 'score', winner, margin, marks: room.marks } };
    }
    case 'resume':
      return state.phase === 'scoring' ? advance(resume(state)) : 'not-now';
    case 'offer':
      if (room.offer || (command.what === 'undo' && room.matched?.ranked) || (command.what === 'undo' ? !undoFor(state, color) : !state.repetition)) return 'not-now';
      return { offer: { what: command.what, by: color } };
    case 'claim': {
      const since = room.matched?.away[opponent(color)];
      return since == null || now - since < AWAY ? 'not-now' : { ...CLEAR, result: { kind: 'left', winner: color } };
    }
    case 'answer': {
      if (!room.offer || room.offer.by === color) return 'not-now';
      if (!command.yes) return { offer: null };
      if (room.offer.what === 'no-result') return { ...CLEAR, result: { kind: 'no-result', winner: null } };
      const back = undoFor(state, room.offer.by);
      return back ? advance(back) : 'not-now';
    }
  }
}

/** A turn starts this late, because the previous move still has to travel to the player. */
const TRAVEL = 500;

/** When the player to move loses on time, or null while no clock runs. */
export function deadline(room: Room): number | null {
  const { clock, config: { time }, matched } = room;
  if (matched && matched.asked !== null) return room.result ? null : matched.asked + ANSWER;
  return clock && time && clock.since !== null ? clock.since + turnLimit(time, clock[stateOf(room).toPlay]) : null;
}

/** Ends the game if the player to move has run out of time; otherwise returns the same room. */
export function expire(room: Room, now: number): Room {
  const due = deadline(room);
  if (due === null || now < due) return room;
  if (room.matched && room.matched.asked !== null) {
    const winner: Color = room.accepted.B ? 'B' : 'W';
    return { ...room, ...CLEAR, matched: { ...room.matched, asked: null }, result: { kind: 'time', winner }, version: room.version + 1 };
  }
  const loser = stateOf(room).toPlay;
  const clock = { ...withTime(room.clock!, loser, { main: 0, periods: 0 }), since: null };
  return { ...room, ...CLEAR, clock, result: { kind: 'time', winner: opponent(loser) }, version: room.version + 1 };
}

export function clockView(room: Room, now: number): RoomView['clock'] {
  if (!room.clock) return undefined;
  const { since, ...clock } = room.clock;
  return { ...clock, spent: since === null ? 0 : Math.max(0, now - since), running: since !== null };
}

/** Charges the turn that just ended and starts the next one. */
function turnClock(before: Room, after: Room, command: Command, now: number): Room {
  const { clock, config: { time } } = before;
  if (!clock || !time || (after.actions === before.actions && !after.result)) return after;
  const { toPlay } = stateOf(before);
  // Agreeing to the other player's request to take back a move costs the player to move nothing.
  const free = clock.since === null || (command.type === 'answer' && before.offer?.by !== toPlay);
  const left = free ? clock[toPlay] : spendTime(time, clock[toPlay], Math.max(0, now - clock.since!)) ?? clock[toPlay];
  const running = !after.result && (after.matched?.ranked ? stateOf(after).phase === 'play' : isTimed(stateOf(after)));
  return { ...after, clock: { ...withTime(clock, toPlay, left), since: running ? now + TRAVEL : null } };
}

/** Applies one command from the player in seat `color`. The returned room is unchanged when it is refused. */
export function handle(room: Room, color: Color, id: string, version: number, command: Command, now: number): { room: Room; refused: Refusal | null } {
  if (room.recent.includes(id)) return { room, refused: null };
  if (room.result) return { room, refused: 'finished' };
  const current = expire(room, now);
  if (current.result) return { room: current, refused: 'finished' };
  // Resigning never depends on the position, so a late one still counts.
  if (version !== room.version && command.type !== 'resign') return { room, refused: 'stale' };
  const out = run(room, color, command, now);
  if (typeof out === 'string') return { room, refused: out };
  const next: Room = { ...room, ...out, version: room.version + 1, recent: [...room.recent, id].slice(-RECENT) };
  if (next.matched) next.matched = { ...next.matched, asked: !next.result && next.accepted.B !== next.accepted.W ? next.matched.asked ?? now : null };
  return { room: turnClock(room, next, command, now), refused: null };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isIndex = (v: unknown, end: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < end;

/** undefined means the game is not timed, null that the setting is invalid. */
function parseTime(v: unknown): TimeControl | null | undefined {
  if (v === undefined) return undefined;
  if (!isObject(v)) return null;
  const { main, periods, period } = v;
  if (!isIndex(main, 86_401) || !isIndex(periods, 31) || !isIndex(period, 3_601)) return null;
  if ((periods > 0) !== (period > 0) || (main === 0 && periods === 0)) return null;
  return { main, periods, period };
}

/** Checks game settings from an untrusted client. */
export function parseConfig(v: unknown): GameConfig | null {
  if (!isObject(v)) return null;
  const { size, rules, komi, handicap } = v;
  if (size !== 9 && size !== 13 && size !== 19) return null;
  if (rules !== 'chinese' && rules !== 'japanese') return null;
  if (typeof komi !== 'number' || !Number.isInteger(komi * 2) || Math.abs(komi) > 100) return null;
  if (handicap !== 0 && !(isIndex(handicap, maxHandicap(size) + 1) && handicap >= 2)) return null;
  const time = parseTime(v.time);
  if (time === null) return null;
  return { size, rules, komi, handicap, ...(time && { time }) };
}

function parseCommand(v: unknown): Command | null {
  if (!isObject(v)) return null;
  switch (v.type) {
    case 'play': return isIndex(v.x, 19) && isIndex(v.y, 19) ? { type: 'play', x: v.x, y: v.y } : null;
    case 'pass': case 'resign': case 'accept': case 'resume': case 'claim': return { type: v.type };
    case 'mark': return (v.kind === 'dead' || v.kind === 'seki') && isIndex(v.point, 361) ? { type: 'mark', kind: v.kind, point: v.point } : null;
    case 'offer': return v.what === 'undo' || v.what === 'no-result' ? { type: 'offer', what: v.what } : null;
    case 'answer': return typeof v.yes === 'boolean' ? { type: 'answer', yes: v.yes } : null;
    default: return null;
  }
}

/** Reads a message from an untrusted client; anything unexpected gives null. */
export function parseMessage(text: unknown): ClientMessage | null {
  if (typeof text !== 'string' || text.length > 1_000) return null;
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(v)) return null;
  if (v.type === 'hello') return typeof v.token === 'string' && TOKEN.test(v.token) ? { type: 'hello', token: v.token } : null;
  if (v.type !== 'command' || typeof v.id !== 'string' || !/^[\w-]{8,64}$/.test(v.id) || !isIndex(v.version, 1e9)) return null;
  const command = parseCommand(v.command);
  return command && { type: 'command', id: v.id, version: v.version, command };
}
