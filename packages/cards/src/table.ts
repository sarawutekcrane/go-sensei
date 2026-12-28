import type { Random } from './cards.ts';

export type Level = 1 | 2 | 3 | 4 | 5;

/**
 * One card game for several players. H is a hand with every secret in it, O the table's options, A an action and
 * V what one player may see. Everything is pure; chance comes only from `random`.
 */
export interface CardGame<H, O, A, V> {
  minSeats: number;
  maxSeats: number;
  /** Reads options from an untrusted source; anything unexpected gives null. */
  readOptions(value: unknown): O | null;
  readAction(value: unknown): A | null;
  /** Whether a new table of this many seats can work with these options. Without this it always can. */
  fits?(options: O, places: number): boolean;
  /** Points or chips of someone who sits down. */
  start(options: O): number;
  canPlay(score: number, options: O): boolean;
  /** Whether these players can start a hand, if having enough of them is not all it takes. */
  canStart?(players: readonly { seat: number; score: number }[], options: O, last: H | null, dealer?: number): boolean;
  /** Whether the host may name the dealer of the next hand. `deal` and `canStart` are then told the seat. */
  namesDealer?: true;
  /** The score after a free refill, or null if none is due. */
  refill?(score: number, options: O): number | null;
  /** Whether the match is over after this hand, by the scores of those who played it. Without this the table goes on until it is closed. */
  finished?(scores: readonly number[], options: O, hand: H): boolean;
  /** For games without turns, where everyone plays at the same time and the table goes on by the clock. */
  live?: Live<H, A>;
  /** Deals to these seats, given clockwise. `last` is the hand before, if there was one. */
  deal(options: O, players: readonly { seat: number; score: number; bot?: boolean; id?: string }[], last: H | null, random: Random, dealer?: number): H;
  /** The seat to act, or null when the hand is over. */
  turn(hand: H): number | null;
  /** While several seats act at the same time: those still to act, and how much each has done already. Otherwise null. `turn` is then one of them. */
  together?(hand: H): readonly { seat: number; done: number }[] | null;
  /** Whether an action holds even if others have acted since it was sent. */
  anytime?(action: A): boolean;
  /** The next state, or null if the action is not allowed. */
  act(hand: H, seat: number, action: A, at?: Moment): H | null;
  /** The level of the computer player that takes over for someone who left or stayed away. Without this the plain action is played. */
  substitute?: Level;
  /** The plain action for a player who is away or out of time. It must always be allowed. */
  basic(hand: H, seat: number): A;
  view(hand: H, seat: number | null): V;
  /** The computer player's choice. It gets only what a person in its seat would see. */
  think(view: V, level: Level, random: Random): A;
  scores(hand: H): readonly { seat: number; score: number }[];
  /** What a finished hand was for each player in it, for the statistics. */
  outcomes(hand: H): readonly Outcome[];
  /** The options of a table that the matchmaker opens. */
  usual: O;
}

/** When something is done: now, and when the running step began. */
export interface Moment { now: number; since: number; random: Random }

export interface Live<H, A> {
  /** Who may do this: the host, whoever draws, everyone at a table that is not public, or null for everyone in the hand. */
  right(action: A): 'host' | 'caller' | 'private' | null;
  /** Changes whenever the time for what comes next begins again. */
  beat(hand: H): number;
  /** Whether a change concerns anyone but the player who made it. If not, the server neither stores it at once nor sends it to the others. */
  loud(before: H, after: H): boolean;
  /** Milliseconds from the beginning of the step until the hand changes by itself, or null. */
  wait(hand: H): number | null;
  /** That change. */
  go(hand: H): H;
  /** Someone has left or did not come back in time. */
  out(hand: H, seat: number): H;
}

/** Won, lost, or null for neither. The gain is in the game's own measure: big blinds or points. */
export interface Outcome { seat: number; won: boolean | null; gain: number }

export interface Seat {
  /** Tells this person or bot from the next one in the same chair. */
  id: string;
  /** A member's name, or null for a guest. */
  name: string | null;
  /** The computer player's level, or null for a person. */
  bot: Level | null;
  score: number;
  /** What the hands of this match have brought them, without refills. Older tables do not have it. */
  net?: number;
  /** Gives up the chair when the hand is over. */
  leaving: boolean;
  /** Plays plain actions until the hand is over, because the person did not come back in time. */
  auto: boolean;
  /** When the person's last connection closed, or null while they are here. */
  away: number | null;
  /** Turns in a row that ran out of time. Someone who keeps missing them gives up the chair. */
  missed: number;
}

export interface TableSettings {
  /** Seconds for one action, or null. */
  time: number | null;
  /** Seconds a person may be away before plain actions are played for them. */
  grace: number;
  /** How quickly computer players act. */
  speed: 'fast' | 'normal' | 'slow';
}

export interface Table<H, O> {
  options: O;
  settings: TableSettings;
  seats: readonly (Seat | null)[];
  host: number;
  hand: H | null;
  /** A hand is being played. */
  playing: boolean;
  /** Hands dealt so far. */
  hands: number;
  /** Grows with every step of a hand, so an action made for an older state is recognised. */
  step: number;
  /** When the running turn began. */
  since: number;
  /** The match is over; the host may start a new one. */
  finished: boolean;
  closed: boolean;
  /** No hand is dealt from this step on, or null for no limit. The server raises it while it has capacity left. */
  limit: number | null;
  /** Whom the host has named as the dealer of the next hand. The id tells whether they are still in that chair. */
  dealer?: { seat: number; id: string } | null;
  /** Who draws in place of the host, in a live game. */
  caller?: { seat: number; id: string } | null;
  /** Anyone can find the table and join. Such a table cannot be paused. */
  open?: boolean;
  recent: readonly string[];
}

export type TableCommand<A> =
  | { type: 'act'; action: A }
  /** For the host. Deals the first hand, the next one, or the first of a new match. No hand is ever dealt by itself. */
  | { type: 'start' }
  | { type: 'bot'; seat: number; level: Level | null }
  /** For the host. Names the dealer of the next hand, also while one is played; null leaves it to the options again. */
  | { type: 'dealer'; seat: number | null }
  /** For the host, at any time: who draws, or null for the host. */
  | { type: 'caller'; seat: number | null }
  /** For the host of a live game, between hands. */
  | { type: 'options'; options: unknown }
  | { type: 'close' }
  | { type: 'refill' }
  | { type: 'leave' }
  /** Keeps the chair after all. */
  | { type: 'stay' };

export type TableRefusal = 'stale' | 'not-your-turn' | 'illegal' | 'not-host' | 'not-now' | 'closed';

export interface SeatView { name: string | null; bot: Level | null; score: number; net: number; leaving: boolean; auto: boolean; present: boolean }

export interface TableView<V, O> {
  code: string;
  options: O;
  settings: TableSettings;
  seats: readonly (SeatView | null)[];
  you: number;
  host: number;
  hand: V | null;
  playing: boolean;
  hands: number;
  /** The step of the hand; sent back with an action. */
  version: number;
  /** Milliseconds of the running turn, as of sending. */
  spent: number;
  /** Enough players are there for another hand. The host starts it. */
  ready: boolean;
  finished: boolean;
  closed: boolean;
  /** The server has no capacity left for more hands today. */
  full: boolean;
  /** The dealer the host has named for the next hand; the seat is null when they have left. Without `ok` the host must choose again before a hand can start. */
  dealer?: { seat: number | null; ok: boolean } | null;
  /** Live games: who draws now, and whether anyone can join. */
  caller?: number;
  open?: boolean;
}

const BOT_PAUSE = { fast: 500, normal: 1200, slow: 2400 } as const;
const AUTO_PAUSE = 700;
/** Allows for the way to the player and back. */
const TRAVEL = 700;
const RECENT = 12;
const MISSES = 3;

export function newTable<H, O>(options: O, settings: TableSettings, places: number): Table<H, O> {
  return {
    options, settings, seats: Array<null>(places).fill(null), host: 0, hand: null, playing: false, hands: 0, step: 0, since: 0,
    finished: false, closed: false, limit: null, recent: [],
  };
}

export function tableRules<H, O, A, V>(game: CardGame<H, O, A, V>) {
  type T = Table<H, O>;
  const withSeat = (t: T, seat: number, change: Partial<Seat>): T => ({ ...t, seats: t.seats.map((s, i) => (i === seat && s ? { ...s, ...change } : s)) });
  const ready = (t: T) => t.seats.flatMap((s, seat) => (s && !s.leaving && game.canPlay(s.score, t.options) ? [{ seat, score: s.score, bot: s.bot !== null, id: s.id }] : []));
  const people = (t: T) => t.seats.flatMap((s, i) => (s && s.bot === null && !s.leaving ? [i] : []));

  /** One person can play alone only at a table with one chair. */
  const least = (t: T) => (t.seats.length === 1 ? game.minSeats : Math.max(2, game.minSeats));
  const inHand = (t: T, seat: number) => t.playing && game.scores(t.hand!).some((s) => s.seat === seat);
  /** Whoever may draw. Someone who leaves loses that to the host. */
  const callerOf = (t: T) => (t.caller && t.seats[t.caller.seat]?.id === t.caller.id && !t.seats[t.caller.seat]!.leaving ? t.caller.seat : t.host);

  const full = (t: T) => t.limit !== null && t.step >= t.limit;
  /** Whether this seat can be the next dealer as things stand. */
  const canDeal = (t: T, seat: number) => ready(t).some((s) => s.seat === seat) && (game.canStart?.(ready(t), t.options, t.hand, seat) ?? true);
  const named = (t: T) => t.dealer && t.seats[t.dealer.seat]?.id === t.dealer.id ? t.dealer.seat : null;
  /** Nobody else is made the dealer in silence when the one the host named cannot be it. */
  const dealerReady = (t: T) => (t.dealer ? named(t) !== null && canDeal(t, named(t)!) : game.canStart?.(ready(t), t.options, t.hand) ?? true);
  /** The table as the next hand finds it: a new match starts with new scores. */
  const upcoming = (t: T): T => (t.finished ? { ...t, seats: t.seats.map((s) => s && { ...s, score: game.start(t.options), net: 0 }), hand: null, finished: false } : t);
  /** Whether a hand can be dealt. Computer players do not go on among themselves. */
  const playable = (t: T) => !full(t) && ready(t).length >= least(t) && dealerReady(t) && ready(t).some(({ seat }) => t.seats[seat]!.bot === null);

  /** Empties chairs, passes the host on and closes a table without people. Only between hands. */
  function tidy(t: T): T {
    let next: T = { ...t, seats: t.seats.map((s) => (s?.leaving ? null : s)) };
    const left = people(next);
    if (left.length === 0) return { ...next, closed: true };
    if (!left.includes(next.host)) next = { ...next, host: left.find((i) => next.seats[i]!.away === null) ?? left[0]! };
    return next;
  }

  /** Between hands, computer players take a refill whenever there is one. */
  function supply(t: T): T {
    if (t.playing || t.closed) return t;
    return { ...t, seats: t.seats.map((s) => (s && s.bot !== null && !game.canPlay(s.score, t.options) ? { ...s, score: game.refill?.(s.score, t.options) ?? s.score } : s)) };
  }

  function deal(t: T, now: number, random: Random): T {
    const hand = game.deal(t.options, ready(t), t.hand, random, named(t) ?? undefined);
    return settle({ ...t, hand, dealer: null, playing: true, hands: t.hands + 1, step: t.step + 1, since: now });
  }

  /** After each step: if the hand is over, scores are written back once and chairs are tidied. */
  function settle(t: T): T {
    if (!t.playing || game.turn(t.hand!) !== null) return t;
    const scores = new Map(game.scores(t.hand!).map((s) => [s.seat, s.score]));
    const seats = t.seats.map((s, i) => (s && scores.has(i) ? { ...s, score: scores.get(i)!, net: (s.net ?? 0) + scores.get(i)! - s.score, auto: false } : s));
    const finished = !!game.finished?.([...scores.values()], t.options, t.hand!);
    return supply(tidy({ ...t, seats, playing: false, finished }));
  }

  /** The next state of a live hand. Its clock starts again only when the game says so. */
  function flow(t: T, hand: H, now: number): T {
    if (hand === t.hand) return t;
    const { loud, beat } = game.live!;
    return settle({ ...t, hand, step: t.step + (loud(t.hand!, hand) ? 1 : 0), since: beat(hand) === beat(t.hand!) ? t.since : now });
  }

  function runLive(t: T, seat: number, action: A, now: number, random: Random): T | TableRefusal {
    const right = game.live!.right(action);
    if (right === 'host' && seat !== t.host) return 'not-host';
    if (right === 'caller' && seat !== callerOf(t)) return 'not-your-turn';
    if (right === 'private' && t.open) return 'not-now';
    if ((right === null || right === 'private') && !inHand(t, seat)) return 'not-your-turn';
    const hand = game.act(t.hand!, seat, action, { now, since: t.since, random });
    return hand === null ? 'illegal' : flow(t, hand, now);
  }

  function act(t: T, seat: number, action: A, now: number): T | null {
    const hand = game.act(t.hand!, seat, action);
    if (!hand) return null;
    // Where all act at the same time, nobody's time starts again because someone else was quick.
    const same = !!game.together?.(t.hand!) && !!game.together(hand);
    return settle({ ...t, hand, step: t.step + 1, since: same ? t.since : now });
  }

  /** The seats that may act now. */
  const acting = (t: T) => game.together?.(t.hand!) ?? [{ seat: game.turn(t.hand!)!, done: 0 }];

  /** When each seat to act is played for: bots after a pause, others when their time is up. */
  function turnsDue(t: T): { seat: number; at: number }[] {
    if (!t.playing || game.live) return [];
    return acting(t).flatMap(({ seat, done }) => {
      const s = t.seats[seat]!;
      if (s.bot !== null) return [{ seat, at: t.since + BOT_PAUSE[t.settings.speed] * (done + 1) }];
      if (s.auto || s.leaving) return [{ seat, at: t.since + AUTO_PAUSE }];
      return t.settings.time === null ? [] : [{ seat, at: t.since + t.settings.time * 1000 + TRAVEL }];
    });
  }
  /** Before the first hand people may close the app, for example to send the invitation. */
  const graceDue = (t: T, s: Seat | null) => (t.hands > 0 && s && s.away !== null && !s.leaving && s.bot === null ? s.away + t.settings.grace * 1000 : null);

  /** When the table next changes by itself, or null. */
  function due(t: T): number | null {
    if (t.closed) return null;
    const wait = t.playing ? game.live?.wait(t.hand!) ?? null : null;
    const times = [wait === null ? null : t.since + wait, ...turnsDue(t).map((d) => d.at), ...t.seats.map((s) => graceDue(t, s))].filter((x): x is number => x !== null);
    return times.length > 0 ? Math.min(...times) : null;
  }

  /** Does what is due by now, one thing at a time. The same table comes back when nothing was due. */
  function tick(t: T, now: number, random: Random): T {
    if (t.closed) return t;
    const gone = t.seats.findIndex((s) => (graceDue(t, s) ?? Infinity) <= now);
    if (gone >= 0) return depart(t, gone);
    if (game.live && t.playing) {
      const wait = game.live.wait(t.hand!);
      return wait !== null && t.since + wait <= now ? flow(t, game.live.go(t.hand!), now) : t;
    }
    const [first, ...rest] = turnsDue(t).filter((d) => d.at <= now);
    if (!first) return t;
    let next = playFor(t, first.seat, now, random);
    // Computer players who act at the same moment take one step together, which keeps the server's work small.
    for (const { seat } of rest) {
      if (!next.playing || t.seats[seat]!.bot === null || !game.together?.(next.hand!)) break;
      next = { ...playFor(next, seat, now, random), step: next.step };
    }
    return next;
  }

  /** Plays for a computer player, or for someone who is away or out of time. */
  function playFor(t: T, seat: number, now: number, random: Random): T {
    const { bot, auto, leaving, missed } = t.seats[seat]!;
    const level = bot ?? (auto || leaving ? game.substitute : null) ?? null;
    const chosen = level === null ? null : game.think(game.view(t.hand!, seat), level, random);
    const next = (chosen && act(t, seat, chosen, now)) ?? act(t, seat, game.basic(t.hand!, seat), now)!;
    // What all do at the same time comes on top of a player's own turns, so it is not counted as a missed one.
    if (bot !== null || auto || leaving || game.together?.(t.hand!)) return next;
    const late = withSeat(next, seat, { missed: missed + 1 });
    return missed + 1 >= MISSES ? depart(late, seat) : late;
  }

  /** Someone gives up their chair: at once between hands, otherwise when the hand is over. */
  function depart(t: T, seat: number): T {
    const playing = inHand(t, seat);
    let next = withSeat(t, seat, { leaving: true, auto: playing });
    if (playing && game.live) next = flow(next, game.live.out(t.hand!, seat), t.since);
    if (playing) return people(next).length === 0 ? { ...next, closed: true } : { ...next, host: tidy(next).host };
    return t.playing ? { ...next, seats: next.seats.map((s, i) => (i === seat ? null : s)), host: tidy(next).host } : supply(tidy(next));
  }

  /** Takes a free chair. Returns null when the table is full or closed. */
  function sit(t: T, id: string, name: string | null): { table: T; seat: number } | null {
    const seat = t.seats.findIndex((s) => s === null);
    if (seat < 0 || t.closed) return null;
    const table: T = { ...t, seats: t.seats.map((s, i) => (i === seat ? { id, name, bot: null, score: game.start(t.options), leaving: false, auto: false, away: null, missed: 0 } : s)) };
    return { table: supply(table), seat };
  }

  function setAway(t: T, seat: number, at: number | null): T {
    const s = t.seats[seat];
    if (!s || s.away === at) return t;
    // Whoever is back before their chair is given up keeps it. The rest of the hand stays with the plain actions.
    return withSeat(t, seat, { away: at, ...(at === null && { leaving: false }) });
  }

  function run(t: T, seat: number, command: TableCommand<A>, now: number, random: Random): T | TableRefusal {
    if (t.closed) return 'closed';
    switch (command.type) {
      case 'act': {
        if (!t.playing) return 'not-now';
        if (game.live) return runLive(t, seat, command.action, now, random);
        if (!acting(t).some((a) => a.seat === seat) || t.seats[seat]!.auto) return 'not-your-turn';
        return act(withSeat(t, seat, { missed: 0 }), seat, command.action, now) ?? 'illegal';
      }
      case 'leave': return depart(t, seat);
      case 'stay': return withSeat(t, seat, { leaving: false, missed: 0 });
      case 'refill': {
        if (t.playing && game.scores(t.hand!).some((s) => s.seat === seat)) return 'not-now';
        const score = game.refill?.(t.seats[seat]!.score, t.options) ?? null;
        return score === null ? 'not-now' : supply(withSeat(t, seat, { score }));
      }
      default:
    }
    if (seat !== t.host) return 'not-host';
    switch (command.type) {
      case 'start': {
        const fresh = upcoming(t);
        if (t.playing || !playable(fresh)) return 'not-now';
        return deal(fresh, now, random);
      }
      case 'bot': {
        const there = t.seats[command.seat];
        if (t.playing || there === undefined || (there && there.bot === null)) return 'not-now';
        const { seat: place, level } = command;
        const bot: Seat | null = level === null ? null : there ? { ...there, bot: level } : { id: `bot-${t.step}-${t.hands}-${place}-${now}`, name: null, bot: level, score: game.start(t.options), leaving: false, auto: false, away: null, missed: 0 };
        return supply({ ...t, seats: t.seats.map((s, i) => (i === place ? bot : s)) });
      }
      case 'dealer': {
        if (!game.namesDealer) return 'not-now';
        if (command.seat === null) return { ...t, dealer: null };
        const s = t.seats[command.seat];
        // During a hand nobody knows yet what the next dealer will have left; that is looked at when it is over.
        if (!s || s.leaving || (!t.playing && !canDeal(upcoming(t), command.seat))) return 'not-now';
        return { ...t, dealer: { seat: command.seat, id: s.id } };
      }
      case 'caller': {
        if (!game.live) return 'not-now';
        if (command.seat === null || command.seat === t.host) return { ...t, caller: null };
        const s = t.seats[command.seat];
        if (!s || s.bot !== null || s.leaving || (t.playing && !inHand(t, command.seat))) return 'not-now';
        return { ...t, caller: { seat: command.seat, id: s.id } };
      }
      case 'options': {
        const options = game.live && !t.playing ? game.readOptions(command.options) : null;
        return options === null ? 'not-now' : { ...t, options };
      }
      case 'close': return { ...t, closed: true, playing: false, hand: t.playing ? null : t.hand }; // An unfinished hand counts for nobody.
    }
  }

  /** Raises the step up to which hands may be dealt. */
  const allow = (t: T, limit: number): T => supply({ ...t, limit });

  /** Applies one command. The table comes back unchanged when it is refused. */
  function handle(t: T, seat: number, id: string, version: number, command: TableCommand<A>, now: number, random: Random): { table: T; refused: TableRefusal | null; /** Only the sender has to know, and storing it can wait. */ quiet?: true } {
    if (t.recent.includes(id)) return { table: t, refused: null };
    if (command.type === 'act' && version !== t.step && !game.anytime?.(command.action)) return { table: t, refused: 'stale' };
    const next = run(t, seat, command, now, random);
    if (typeof next === 'string') return { table: t, refused: next };
    const quiet = !!game.live && command.type === 'act' && next.step === t.step;
    return { table: { ...next, recent: [...t.recent, id].slice(-RECENT) }, refused: null, ...(quiet && { quiet }) };
  }

  function view(t: T, seat: number, code: string, here: (seat: number) => boolean, now: number): TableView<V, O> {
    const { options, settings, host, hand, playing, hands, step, since, finished, closed } = t;
    return {
      code, options, settings, host, playing, hands, version: step, finished, closed, full: !playing && full(t), you: seat,
      seats: t.seats.map((s, i) => s && { name: s.name, bot: s.bot, score: s.score, net: s.net ?? 0, leaving: s.leaving, auto: s.auto, present: s.bot !== null || here(i) }),
      hand: hand && game.view(hand, seat),
      spent: playing ? Math.max(0, now - since) : 0,
      ready: !playing && !closed && playable(t),
      ...(game.live && { caller: callerOf(t), open: !!t.open }),
      ...(t.dealer && { dealer: { seat: named(t), ok: named(t) !== null && !t.seats[named(t)!]!.leaving && (playing || canDeal(upcoming(t), named(t)!)) } }),
    };
  }

  function readCommand(v: unknown): TableCommand<A> | null {
    if (!isObject(v)) return null;
    switch (v.type) {
      case 'act': {
        const action = game.readAction(v.action);
        return action === null ? null : { type: 'act', action };
      }
      case 'start': case 'close': case 'refill': case 'leave': case 'stay': return { type: v.type };
      case 'bot': return Number.isInteger(v.seat) && (v.seat as number) >= 0 && (v.level === null || isLevel(v.level)) ? { type: 'bot', seat: v.seat as number, level: v.level } : null;
      case 'dealer': case 'caller': return v.seat === null || (Number.isInteger(v.seat) && (v.seat as number) >= 0) ? { type: v.type, seat: v.seat as number | null } : null;
      case 'options': return isObject(v.options) ? { type: 'options', options: v.options } : null;
      default: return null;
    }
  }

  /** Reads a message from an untrusted client; anything unexpected gives null. */
  function readMessage(text: unknown): { type: 'hello'; token: string } | { type: 'command'; id: string; version: number; command: TableCommand<A> } | null {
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

  return { due, tick, sit, setAway, allow, handle, view, readMessage };
}

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
export const isLevel = (v: unknown): v is Level => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 5;

export function readTableSettings(v: unknown): TableSettings | null {
  if (!isObject(v)) return null;
  const { time, grace, speed } = v;
  const whole = (n: unknown, least: number, most: number): n is number => Number.isInteger(n) && (n as number) >= least && (n as number) <= most;
  if ((time !== null && !whole(time, 2, 600)) || !whole(grace, 1, 1800) || (speed !== 'fast' && speed !== 'normal' && speed !== 'slow')) return null;
  return { time, grace, speed };
}
