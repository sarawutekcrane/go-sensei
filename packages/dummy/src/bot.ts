import { suitOf, type Card, type Level, type Random } from '@go-sensei/cards';
import { bestLay, earns, faultOf, isSpeto, knockPoints, knocks, laidBy, lastKnocks, own, takes, without, worth } from './groups.ts';
import { dummy, type Action, type Hand, type View } from './index.ts';

/** How each level plays. No free engine for these rules was found, so this one is the project's own. */
interface Plan {
  /** How far a choice may be from the best one, in points. */
  noise: number;
  /** Chance of missing that a discard costs a penalty. */
  blind: number;
  /** How many ways the closed cards may lie are played out for each choice, and how many choices are compared. */
  trials: number;
  choices: number;
}
const PLANS: Record<Level, Plan> = {
  1: { noise: 90, blind: 0.9, trials: 0, choices: 0 },
  2: { noise: 40, blind: 0.4, trials: 0, choices: 0 },
  3: { noise: 18, blind: 0.1, trials: 0, choices: 0 },
  4: { noise: 0, blind: 0, trials: 0, choices: 0 },
  5: { noise: 0, blind: 0, trials: 40, choices: 5 },
};

/** What one seat knows, taken from its view or from a hand that is played out. */
interface Known extends Pick<View, 'pile' | 'groups' | 'head' | 'phase' | 'opening' | 'thrown'> { seat: number; cards: readonly Card[]; born: boolean }

const sum = (cards: readonly Card[]) => cards.reduce((n, c) => n + worth(c), 0);

/** Choices with an estimate in points, best first. */
type Rated = { action: Action; value: number }[];
const sorted = (all: Rated) => all.sort((a, b) => b.value - a.value);

/** What a hand is worth: points it can lay, against points it is stuck with. */
function hopes(cards: readonly Card[], groups: Known['groups'], born: boolean): number {
  const lay = bestLay(cards, groups).worth;
  return (born ? lay : lay * 0.4) - 0.5 * (sum(cards) - lay);
}

function acquire({ cards, born, pile, groups, head, opening, seat }: Known): Rated {
  const all: Rated = [{ action: { type: 'draw' }, value: hopes(cards, groups, born) + 3 }];
  if (opening) return all;
  for (const [i, card] of pile.entries()) {
    for (const group of takes(cards, pile, card)) {
      const rest = without([...cards, ...pile.slice(i)], group);
      all.push({ action: { type: 'take', card, group }, value: group.reduce((n, c) => n + earns(c, head), 0) + hopes(rest, [...groups, own(group, seat)], true) + (born ? 0 : 20) });
    }
  }
  return sorted(all);
}

const bestKnock = <K extends Parameters<typeof knockPoints>[0]>(all: readonly K[], laid: readonly Card[], head: Card): K => all.reduce((a, b) => (knockPoints(b, laid, head) > knockPoints(a, laid, head) ? b : a));

/** How much a card is worth keeping. */
function keep(c: Card, { cards, pile }: Known): number {
  let v = isSpeto(c) ? 10 : 0;
  const near = (d: Card) => (d % 13 === c % 13 ? 6 : suitOf(d) !== suitOf(c) ? 0 : Math.abs(d - c) === 1 ? 6 : Math.abs(d - c) === 2 ? 3 : 0);
  for (const d of cards) if (d !== c) v += near(d);
  for (const d of pile) v += near(d) * 0.4;
  return v;
}

function throwAway(k: Known, blind: () => boolean): Rated {
  return sorted(k.cards.map((card) => ({ action: { type: 'discard', card }, value: -keep(card, k) - (faultOf(card, k.pile, k.groups) !== null && !blind() ? 50 : 0) })));
}

/** Laying and knocking are nearly always right at once; null when only a discard is left to choose. */
function lay({ cards, born, groups, head, seat }: Known): Action | null {
  const ways = knocks(cards, groups, !groups.some((g) => g.owner === seat));
  if (ways.length > 0) {
    const { down, use } = bestKnock(ways, laidBy(groups, seat), head);
    return { type: 'knock', down, use };
  }
  if (!born) return null;
  const piece = bestLay(cards, groups).use.find((p) => p.cards.length < cards.length);
  if (!piece) return null;
  return piece.onto === null ? { type: 'meld', cards: piece.cards } : { type: 'lay', card: piece.cards[0]!, onto: piece.onto };
}

function last({ cards, pile, groups, head }: Known): Action {
  const ways = lastKnocks(cards, pile, groups);
  if (ways.length === 0) return { type: 'pass' };
  const { down, use, take } = bestKnock(ways, [], head);
  return { type: 'knock', down, use, take };
}

/** A sound move without looking ahead; also how everyone plays when a choice is played out. */
function plain(k: Known): Action {
  if (k.phase === 'last') return last(k);
  if (k.phase === 'draw') return acquire(k)[0]!.action;
  return lay(k) ?? throwAway(k, () => false)[0]!.action;
}

/** One way the closed cards may lie, by what this seat knows. */
function imagine(view: View, random: Random): Hand {
  const open = new Set([...view.pile, ...view.groups.flatMap((g) => g.cards.map((c) => c.card)), ...view.players.flatMap((p) => p.cards ?? p.seen)]);
  const closed = Array.from({ length: 52 }, (_, c) => c).filter((c) => !open.has(c));
  for (let i = closed.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [closed[i], closed[j]] = [closed[j]!, closed[i]!];
  }
  const { you: _, ...table } = view;
  const players = view.players.map(({ count, cards, ...p }) => ({ ...p, cards: cards ?? [...p.seen, ...closed.splice(0, count - p.seen.length)] }));
  return { ...table, players, stock: closed };
}

/** Plays a hand to its end and returns this seat's points compared with the others'. */
function playOut(from: Hand, seat: number): number {
  let h = from;
  while (h.turn !== null) {
    const p = h.players.find((x) => x.seat === h.turn)!;
    h = dummy.act(h, h.turn, plain({ ...h, seat: p.seat, cards: p.cards, born: p.born })) ?? dummy.act(h, h.turn, dummy.basic(h, h.turn))!;
  }
  const net = (s: number) => h.result!.accounts.find((a) => a.seat === s)!.net;
  const others = h.players.filter((p) => p.seat !== seat);
  return net(seat) - others.reduce((n, p) => n + net(p.seat), 0) / others.length;
}

/** Chooses from what this seat can see; no other cards are known here. */
export function think(view: View, level: Level, random: Random): Action {
  const plan = PLANS[level];
  const seat = view.you!;
  const me = view.players.find((p) => p.seat === seat)!;
  const known: Known = { ...view, seat, cards: me.cards!, born: me.born };
  if (view.phase === 'last') return last(known);
  const laying = view.phase === 'play' ? lay(known) : null;
  if (laying) return laying;
  const roll = () => random(10_000) / 10_000;
  const rated = view.phase === 'draw' ? acquire(known) : throwAway(known, () => roll() < plan.blind);
  if (plan.trials === 0) return sorted(rated.map((r) => ({ ...r, value: r.value + roll() * plan.noise })))[0]!.action;
  const choices = rated.slice(0, plan.choices);
  if (choices.length === 1) return choices[0]!.action;
  const totals = choices.map(() => 0);
  for (let n = 0; n < plan.trials; n++) {
    const hand = imagine(view, random);
    choices.forEach(({ action }, i) => { totals[i]! += playOut(dummy.act(hand, seat, action)!, seat); });
  }
  return choices[totals.indexOf(Math.max(...totals))]!.action;
}
