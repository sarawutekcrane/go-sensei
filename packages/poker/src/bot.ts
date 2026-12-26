import type { Card, Level, Random } from '@go-sensei/cards';
import type { Action, View } from './index.ts';
import { score } from './ranking.ts';

/** How each level plays. No free poker engine was found that runs in a browser and on the server's free plan, so this one is the project's own. */
interface Plan {
  /** Hands played out to estimate the chance of winning. */
  trials: number;
  /** Largest error added to that chance. */
  error: number;
  /** How far an opponent's bets are taken as a sign of a good hand: not at all, somewhat, or by their size. */
  careful: 0 | 1 | 2;
  /** How much better than the price of a call a hand must be; negative numbers call too often. */
  margin: number;
  /** Chance of betting without a good hand. */
  bluff: number;
}
const PLANS: Record<Level, Plan> = {
  1: { trials: 20, error: 0.3, careful: 0, margin: -0.18, bluff: 0.02 },
  2: { trials: 40, error: 0.23, careful: 0, margin: -0.12, bluff: 0.04 },
  3: { trials: 80, error: 0.1, careful: 0, margin: -0.02, bluff: 0.06 },
  4: { trials: 120, error: 0.12, careful: 1, margin: -0.02, bluff: 0.08 },
  5: { trials: 250, error: 0, careful: 2, margin: 0.01, bluff: 0.12 },
};

/** The share of the pot this hand wins on average against hands nobody has seen. */
export function chance(own: readonly Card[], board: readonly Card[], rivals: readonly { picks: number }[], trials: number, random: Random): number {
  const known = new Set([...own, ...board]);
  const deck = Array.from({ length: 52 }, (_, c) => c).filter((c) => !known.has(c));
  let won = 0;
  for (let n = 0; n < trials; n++) {
    let left = deck.length;
    const draw = () => {
      const i = random(left--);
      const c = deck[i]!;
      deck[i] = deck[left]!;
      deck[left] = c;
      return c;
    };
    // Someone who has bet is taken to hold the best of a few hands, judged by the cards on the table now.
    const theirs = rivals.map(({ picks }) => {
      let best = [draw(), draw()];
      for (let i = 1; i < picks; i++) {
        const next = [draw(), draw()];
        if (score([...next, ...board]) > score([...best, ...board])) best = next;
      }
      return best;
    });
    const all = [...board];
    while (all.length < 5) all.push(draw());
    const mine = score([...own, ...all]);
    let equal = 1;
    let lost = false;
    for (const t of theirs) {
      const s = score([...t, ...all]);
      if (s > mine) {
        lost = true;
        break;
      }
      if (s === mine) equal++;
    }
    if (!lost) won += 1 / equal;
  }
  return won / trials;
}

/** Chooses from what this seat can see; no other cards are known here. */
export function think(view: View, level: Level, random: Random): Action {
  const { legal, players, pot, bet, board, options } = view;
  const me = players.find((p) => p.seat === view.you)!;
  const plan = PLANS[level];
  const roll = () => random(10_000) / 10_000;
  const rivals = players.filter((p) => p !== me && !p.folded);
  /** One for a hand like any other, more for someone who has put in much. */
  const picks = (p: (typeof rivals)[number]) => {
    if (plan.careful === 0 || !(p.did === 'raise' || (bet > options.big && p.bet === bet))) return 1;
    return plan.careful === 2 && p.bet - me.bet > (pot - p.bet) * 0.6 ? 3 : 2;
  };
  const equity = chance(me.cards!, board, rivals.map((p) => ({ picks: picks(p) })), plan.trials, random) + (roll() * 2 - 1) * plan.error;
  const { call, raise } = legal!;
  const fair = 1 / (rivals.length + 1);

  const raiseTo = (part: number): Action => {
    const to = Math.round(bet + part * (pot + call));
    const { min, max } = raise!;
    // Putting in nearly everything is the same as putting in everything.
    return { type: 'raise', to: to > max * 0.8 && equity > 0.6 ? max : Math.min(max, Math.max(min, to)) };
  };
  if (raise) {
    const value = equity > Math.max(fair * 1.55, 0.5) + (me.did === 'raise' || bet > options.big * 6 ? 0.14 : 0);
    if (value && roll() < 0.85) return raiseTo(plan.careful === 2 ? 0.4 + equity * 0.6 : 0.45 + 0.5 * roll());
    if (roll() < plan.bluff && call <= pot * 0.35 && raise.min < me.stack * 0.35) return raiseTo(0.5);
  }
  if (call === 0) return { type: 'check' };
  return equity > call / (pot + call) + plan.margin ? { type: 'call' } : { type: 'fold' };
}
