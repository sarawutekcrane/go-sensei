import { isObject, type CardGame, type Live, type Random } from '@go-sensei/cards';
import { CENTER, FULL, PATTERNS, completed, meets, ways, type Combine, type Mask, type Pattern } from './patterns.ts';

export { CENTER, FULL, LINES, PATTERNS, WAYS, completed, meets, missing, ways, type Combine, type Mask, type Pattern } from './patterns.ts';

export const BALLS = 75;
export const LETTERS = 'BINGO';
/** B is 1 to 15, I 16 to 30, N 31 to 45, G 46 to 60 and O 61 to 75. */
export const letterOf = (ball: number) => LETTERS[Math.floor((ball - 1) / 15)]!;

export interface Options {
  /** Cards for each player, the same for everyone. */
  cards: number;
  /** The middle square counts from the start. Without it the middle is an ordinary N number. */
  free: boolean;
  draw: 'auto' | 'manual';
  /** Seconds between two balls when they come by themselves. */
  every: number;
  marking: 'auto' | 'manual';
  claim: 'auto' | 'manual';
  /** Seconds in which others can still confirm after the first bingo. */
  confirm: number;
  /** How many rounds a match has, or null to go on until the table is closed. */
  rounds: number | null;
  /** The patterns to complete; for stages in this order. */
  targets: readonly Pattern[];
  /** Draws this many patterns by lot for each round instead. */
  random: number | null;
  combine: Combine;
}
export const EVERY = { least: 2, most: 60 } as const;
export const CONFIRM = { least: 3, most: 30 } as const;

/** 25 numbers row by row; 0 is the free square. */
export type BingoCard = readonly number[];

export interface Player {
  seat: number;
  /** Tells this person from the next one in the same chair, who gets cards of their own. */
  id: string | undefined;
  bot: boolean;
  /** Rounds won before this one. */
  before: number;
  cards: readonly BingoCard[];
  /** The squares the player has marked on each card, right or wrong. Computer players and automatic marking need none. */
  marks: readonly Mask[];
  /** Left or did not come back in time: takes no further part in this round. */
  out: boolean;
  /** Wrong calls so far, and until when this player cannot call again. */
  wrong: number;
  locked: number;
}

/** One winner of a stage with their first card that qualified. */
export interface Win { seat: number; card: number; way: Mask; patterns: readonly Pattern[] }
/** What a stage was played for and how it ended. Without stages a round has just one. */
export interface StageResult { patterns: readonly Pattern[]; wins: readonly Win[]; /** Balls out when it was decided. */ balls: number }

export interface Hand {
  options: Options;
  round: number;
  /** Everyone looks at their cards; balls are drawn; others may confirm after the first bingo; or the last chance after ball 75. */
  phase: 'cards' | 'draw' | 'window' | 'final';
  targets: readonly Pattern[];
  stage: number;
  players: readonly Player[];
  /** All 75 balls in the order they come out. It never leaves the server. */
  balls: readonly number[];
  out: number;
  wins: readonly Win[];
  results: readonly StageResult[];
  /** Milliseconds that were left before the next ball when the round was paused. */
  paused: number | null;
  asked: { by: number; yes: readonly number[] } | null;
  /** Milliseconds before the next ball, when that is not the usual time. */
  lead: number | null;
  /** Grows whenever the time for what comes next begins again. */
  beats: number;
  over: boolean;
}

export type Action =
  /** Before the balls: other numbers for one card, or for all. */
  | { type: 'cards'; card: number | null }
  /** For the host. */
  | { type: 'begin' }
  /** For whoever draws. `after` is how many balls were out, so a repeated request draws nothing more. */
  | { type: 'draw'; after: number }
  | { type: 'mark'; marks: readonly Mask[] }
  /** Bingo! It brings the marks along, in case the last ones are still on their way. */
  | { type: 'claim'; marks: readonly Mask[] }
  | { type: 'pause'; yes: boolean }
  | { type: 'resume' };

export interface PlayerView { seat: number; before: number; bot: boolean; out: boolean; /** Shown to everyone once the round is over, for winners only. */ cards: readonly BingoCard[] | null }
export interface View {
  options: Options;
  you: number | null;
  round: number;
  phase: Hand['phase'];
  targets: readonly Pattern[];
  stage: number;
  players: readonly PlayerView[];
  /** The balls that are out, the newest last. */
  drawn: readonly number[];
  cards: readonly BingoCard[];
  marks: readonly Mask[];
  wrong: number;
  /** Who has confirmed a bingo in this stage. */
  won: readonly number[];
  results: readonly StageResult[];
  paused: boolean;
  asked: { by: number; yes: readonly number[] } | null;
  /** Milliseconds from the beginning of this step until it ends by itself, for a round that waits for bingos. */
  closes: number | null;
  over: boolean;
}

/** A computer player looks this long before it marks and calls. The same for all of them. */
export const BOT_PACE = 1500;
const FIRST_BALL = 2000;
const LOCK = 2000;

const pickFrom = <T>(from: readonly T[], n: number, random: Random): T[] => {
  const rest = [...from];
  return Array.from({ length: n }, () => rest.splice(random(rest.length), 1)[0]!);
};
const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);

function newCard(free: boolean, random: Random): BingoCard {
  const columns = range(0, 5).map((c) => pickFrom(range(c * 15 + 1, 15), 5, random));
  return range(0, 25).map((i) => (free && i === CENTER ? 0 : columns[i % 5]![Math.floor(i / 5)]!));
}
/** A card that nobody in the round has. */
function otherCard(free: boolean, taken: Set<string>, random: Random): BingoCard {
  for (;;) {
    const card = newCard(free, random);
    const key = card.join();
    if (taken.has(key)) continue;
    taken.add(key);
    return card;
  }
}

export const drawnOf = (h: Pick<Hand, 'balls' | 'out'>) => h.balls.slice(0, h.out);
/** The squares that count: the free one, and marked ones whose number is out. */
export function coveredOf(card: BingoCard, marks: Mask, drawn: ReadonlySet<number>): Mask {
  return card.reduce((m, n, i) => (n === 0 || (marks & (1 << i) && drawn.has(n)) ? m | (1 << i) : m), 0);
}
/** The ways to win right now. */
export const goal = ({ targets, stage, options: { combine } }: Pick<Hand, 'targets' | 'stage'> & { options: Pick<Options, 'combine'> }) => ({
  patterns: combine === 'stages' ? [targets[stage]!] : targets,
  list: combine === 'stages' ? ways([targets[stage]!], false) : ways(targets, combine === 'all'),
});

const marksOf = (h: Hand, p: Player) => (p.bot || h.options.marking === 'auto' ? p.cards.map(() => FULL) : p.marks);

/** This player's bingo in the running stage, or null. One card must do it alone. */
function winOf(h: Hand, p: Player): Win | null {
  const drawn = new Set(drawnOf(h));
  const { patterns, list } = goal(h);
  const marks = marksOf(h, p);
  for (const [card, numbers] of p.cards.entries()) {
    const covered = coveredOf(numbers, marks[card]!, drawn);
    const way = completed(covered, list);
    if (way !== null) return { seat: p.seat, card, way, patterns: patterns.filter((x) => meets(covered, x)) };
  }
  return null;
}

const playing = (h: Hand) => !h.over && h.phase !== 'cards' && h.paused === null;
const waiting = (h: Hand) => h.players.filter((p) => !p.out && !h.wins.some((w) => w.seat === p.seat));
/** Computer players who will call in a moment. */
const callers = (h: Hand) => (playing(h) ? waiting(h).filter((p) => p.bot).flatMap((p) => winOf(h, p) ?? []) : []);
/** Whether everything is marked and called by the table itself, so that nobody needs time for it. */
const instant = ({ marking, claim }: Options) => marking === 'auto' && claim === 'auto';

/** Adds bingos. The first of a stage stops the balls and gives everyone else the same time to confirm. */
function add(h: Hand, wins: readonly Win[]): Hand {
  if (wins.length === 0) return h;
  const next = { ...h, wins: [...h.wins, ...wins] };
  return h.phase === 'window' ? next : { ...next, phase: 'window', asked: null, lead: null, beats: h.beats + 1 };
}
/** Where bingos are called by themselves, looks who has one now. */
const look = (h: Hand): Hand => (h.options.claim === 'manual' || !playing(h) ? h : add(h, waiting(h).filter((p) => !p.bot || instant(h.options)).flatMap((p) => winOf(h, p) ?? [])));

function drawBall(h: Hand): Hand {
  const out = h.out + 1;
  return look({ ...h, out, phase: out === BALLS ? 'final' : 'draw', lead: null, asked: null, beats: h.beats + 1 });
}

/** Ends the running stage for good and goes on to the next, with the same cards, marks and balls. */
function close(h: Hand): Hand {
  const { patterns } = goal(h);
  const results = [...h.results, { patterns, wins: h.wins, balls: h.out }];
  const last = h.options.combine !== 'stages' || h.stage + 1 === h.targets.length;
  if (last) return { ...h, results, over: true, beats: h.beats + 1 };
  return look({ ...h, results, stage: h.stage + 1, wins: [], phase: h.out === BALLS ? 'final' : 'draw', lead: null, beats: h.beats + 1 });
}

function wait(h: Hand): number | null {
  if (!playing(h)) return null;
  // Nobody is left who could still confirm: a player alone, or everyone has.
  if (h.phase === 'window' && waiting(h).length === 0) return 0;
  const end = h.phase !== 'draw' ? h.options.confirm * 1000 : h.options.draw === 'auto' ? h.lead ?? h.options.every * 1000 : null;
  return callers(h).length > 0 ? Math.min(BOT_PACE, end ?? Infinity) : end;
}

const live: Live<Hand, Action> = {
  right: (action) => (action.type === 'begin' ? 'host' : action.type === 'draw' ? 'caller' : action.type === 'pause' || action.type === 'resume' ? 'private' : null),
  beat: (h) => h.beats,
  /** Marks and wrong calls concern nobody else. */
  loud: (a, b) => a.beats !== b.beats || a.wins !== b.wins || a.asked !== b.asked || a.players.some((p, i) => p.cards !== b.players[i]!.cards || p.out !== b.players[i]!.out),
  wait,
  go(h) {
    const bots = callers(h);
    if (bots.length > 0) return add(h, bots);
    return h.phase === 'draw' ? drawBall(h) : close(h);
  },
  out: (h, seat) => ({ ...h, asked: null, players: h.players.map((p) => (p.seat === seat ? { ...p, out: true } : p)) }),
};

const whole = (n: unknown, least: number, most: number): n is number => Number.isInteger(n) && (n as number) >= least && (n as number) <= most;
const readMarks = (v: unknown): readonly Mask[] | null => (Array.isArray(v) && v.length > 0 && v.length <= 4 && v.every((m: unknown) => whole(m, 0, FULL)) ? (v as Mask[]) : null);

/** The owner's rules 1.0. Decisions: docs/einsun/OWNER_DECISIONS.md, BG.1 to BG.50. */
export const bingo: CardGame<Hand, Options, Action, View> = {
  minSeats: 1,
  maxSeats: 8,
  live,
  usual: { cards: 2, free: true, draw: 'auto', every: 5, marking: 'manual', claim: 'manual', confirm: 5, rounds: null, targets: ['line'], random: null, combine: 'any' },
  readOptions(v) {
    if (!isObject(v)) return null;
    const { cards, free, draw, every, marking, claim, confirm, rounds, targets, random, combine } = v;
    const way = (x: unknown): x is 'auto' | 'manual' => x === 'auto' || x === 'manual';
    if (!whole(cards, 1, 4) || typeof free !== 'boolean' || !way(draw) || !way(marking) || !way(claim)) return null;
    if (!whole(every, EVERY.least, EVERY.most) || !whole(confirm, CONFIRM.least, CONFIRM.most) || (rounds !== null && !whole(rounds, 1, 100))) return null;
    if (combine !== 'any' && combine !== 'all' && combine !== 'stages') return null;
    if (random !== null && !whole(random, 1, PATTERNS.length)) return null;
    if (!Array.isArray(targets) || targets.length === 0 || new Set(targets).size !== targets.length || !targets.every((p: unknown) => PATTERNS.includes(p as Pattern))) return null;
    return { cards, free, draw, every, marking, claim, confirm, rounds, targets: targets as Pattern[], random, combine };
  },
  readAction(v) {
    if (!isObject(v)) return null;
    switch (v.type) {
      case 'begin': case 'resume': return { type: v.type };
      case 'cards': return v.card === null || whole(v.card, 0, 3) ? { type: 'cards', card: v.card } : null;
      case 'draw': return whole(v.after, 0, BALLS - 1) ? { type: 'draw', after: v.after } : null;
      case 'mark': case 'claim': {
        const marks = readMarks(v.marks);
        return marks && { type: v.type, marks };
      }
      case 'pause': return typeof v.yes === 'boolean' ? { type: 'pause', yes: v.yes } : null;
      default: return null;
    }
  },
  /** A seat's score is the number of rounds it has won at this table. */
  start: () => 0,
  canPlay: () => true,
  finished: (_scores, options, hand) => options.rounds !== null && hand.round >= options.rounds,

  deal(options, seats, last, random) {
    const taken = new Set<string>();
    const kept = last && last.options.free === options.free && last.options.cards === options.cards ? last.players : [];
    for (const p of kept) for (const c of p.cards) taken.add(c.join());
    // Cards stay from round to round until their owner asks for others.
    const players = seats.map(({ seat, score, bot = false, id }): Player => {
      const old = kept.find((p) => p.seat === seat && p.id === id);
      const cards = old?.cards ?? range(0, options.cards).map(() => otherCard(options.free, taken, random));
      return { seat, id, bot, before: score, cards, marks: cards.map(() => 0), out: false, wrong: 0, locked: 0 };
    });
    return {
      options, round: (last?.round ?? 0) + 1, phase: 'cards', targets: options.random === null ? options.targets : pickFrom(PATTERNS, options.random, random), stage: 0, players,
      balls: pickFrom(range(1, BALLS), BALLS, random), out: 0, wins: [], results: [], paused: null, asked: null, lead: null, beats: 0, over: false,
    };
  },
  turn: (h) => (h.over ? null : h.players[0]!.seat),
  /** Every action says itself what it was meant for. */
  anytime: () => true,
  act(h, seat, action, at) {
    const p = h.players.find((x) => x.seat === seat);
    const set = (part: Partial<Player>): Hand => ({ ...h, players: h.players.map((x) => (x === p ? { ...x, ...part } : x)) });
    const { now, since, random } = at!;
    if (h.over) return null;
    switch (action.type) {
      case 'begin':
        return h.phase === 'cards' ? { ...h, phase: 'draw', lead: FIRST_BALL, beats: h.beats + 1 } : null;
      case 'draw':
        return h.options.draw === 'manual' && h.phase === 'draw' && h.paused === null && action.after === h.out ? drawBall(h) : null;
      default:
    }
    if (!p || p.out) return null;
    switch (action.type) {
      case 'cards': {
        if (h.phase !== 'cards' || (action.card !== null && action.card >= p.cards.length)) return null;
        const taken = new Set(h.players.flatMap((x) => x.cards.map((c) => c.join())));
        return set({ cards: p.cards.map((c, i) => (action.card === null || action.card === i ? otherCard(h.options.free, taken, random) : c)) });
      }
      case 'mark':
        if (h.options.marking === 'auto' || h.phase === 'cards' || h.paused !== null || action.marks.length !== p.cards.length) return null;
        return look(set({ marks: action.marks }));
      case 'claim': {
        if (h.options.claim === 'auto' || !playing(h) || now < p.locked || action.marks.length !== p.cards.length) return null;
        if (h.wins.some((w) => w.seat === seat)) return h; // Said twice.
        const marked = set({ marks: action.marks });
        const win = winOf(marked, marked.players.find((x) => x.seat === seat)!);
        return win ? add(marked, [win]) : set({ marks: action.marks, wrong: p.wrong + 1, locked: now + LOCK });
      }
      case 'pause': {
        if (h.phase !== 'draw' || h.paused !== null) return null;
        if (!action.yes) return h.asked ? { ...h, asked: null } : null;
        const yes = [...new Set([...(h.asked?.yes ?? []), seat])];
        if (h.players.some((x) => !x.bot && !x.out && !yes.includes(x.seat))) return { ...h, asked: { by: h.asked?.by ?? seat, yes } };
        const end = h.options.draw === 'auto' ? h.lead ?? h.options.every * 1000 : 0;
        return { ...h, asked: null, paused: Math.max(0, end - (now - since)), beats: h.beats + 1 };
      }
      case 'resume':
        return h.paused === null ? null : look({ ...h, paused: null, lead: Math.max(500, h.paused), beats: h.beats + 1 });
    }
  },
  view(h, seat) {
    const p = h.players.find((x) => x.seat === seat);
    const { options, round, phase, targets, stage, results, asked, over } = h;
    const winners = new Set(results.flatMap((r) => r.wins.map((w) => w.seat)));
    return {
      options, you: seat, round, phase, targets, stage, results, asked, over, drawn: drawnOf(h), paused: h.paused !== null,
      cards: p?.cards ?? [], marks: p?.marks ?? [], wrong: p?.wrong ?? 0, won: h.wins.map((w) => w.seat),
      closes: playing(h) && phase !== 'draw' ? options.confirm * 1000 : null,
      players: h.players.map((x) => ({ seat: x.seat, before: x.before, bot: x.bot, out: x.out, cards: over && winners.has(x.seat) ? x.cards : null })),
    };
  },
  /** Computer players follow `live`; nobody has turns here. */
  basic: () => ({ type: 'resume' }),
  think: () => ({ type: 'resume' }),
  /** Someone who won several stages still won one round. */
  scores: (h) => h.players.map(({ seat, before }) => ({ seat, score: before + (h.over && h.results.some((r) => r.wins.some((w) => w.seat === seat)) ? 1 : 0) })),
  /** Bingo is never counted anywhere (BG.45). */
  outcomes: () => [],
};
