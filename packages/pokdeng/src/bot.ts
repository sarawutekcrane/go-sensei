import type { Card, Level, Random } from '@go-sensei/cards';
import { against, evaluate, isPok, type Value } from './evaluate.ts';
import type { Action, View } from './index.ts';

/** How each level plays. No engine for the owner's rules exists, so this one is the project's own. */
interface Plan {
  /** Chance of doing the opposite of what it thinks is right. */
  slip: number;
  /** Highest points with which it still draws, without and with a deng of two cards. */
  draw: readonly [number, number];
  /** How many ways the closed cards may lie are played out. 0: it goes by its points alone. */
  trials: number;
  /** As the dealer: chance of looking at the other hands before the own choice. */
  look: number;
}
const PLANS: Record<Level, Plan> = {
  1: { slip: 0.35, draw: [5, 5], trials: 0, look: 0 },
  2: { slip: 0.12, draw: [5, 4], trials: 0, look: 0.2 },
  3: { slip: 0, draw: [4, 3], trials: 0, look: 0.6 },
  4: { slip: 0, draw: [4, 3], trials: 30, look: 0.8 },
  5: { slip: 0, draw: [4, 3], trials: 400, look: 1 },
};

const byPoints = (value: Value, [plain, deng]: Plan['draw']) => value.points <= (value.times === 1 ? plain : deng);
/** How a sensible player with these two cards chooses; used to guess at closed hands. */
const usual = (cards: readonly Card[]) => byPoints(evaluate(cards), [4, 3]);

/** Chips that drawing brings on average, less what staying brings, over ways the closed cards may lie. */
function gain({ players, you, dealer }: View, trials: number, random: Random): number {
  const mine = players.find((p) => p.seat === you)!.cards! as readonly Card[]; // All of them are turned up before the choice.
  const seen = new Set(players.flatMap((p) => p.cards ?? []));
  const rest = Array.from({ length: 52 }, (_, c) => c).filter((c) => !seen.has(c));
  let sum = 0;
  for (let i = 0; i < trials; i++) {
    let left = rest.length;
    const next = () => {
      const j = random(left--);
      [rest[j], rest[left]] = [rest[left]!, rest[j]!];
      return rest[left]!;
    };
    const take = next();
    const drawn = evaluate([...mine, take]);
    const stayed = evaluate(mine);
    // A closed hand is no Pok, and its owner is taken to have chosen sensibly.
    const closed = (did: 'draw' | 'stay' | null): Card[] => {
      for (let tries = 0; ; tries++) {
        const before = left;
        const two = [next(), next()];
        const draws = usual(two);
        if (!isPok(two) && (did === null || tries > 20 || draws === (did === 'draw'))) return did === 'draw' || (did === null && draws) ? [...two, next()] : two;
        left = before;
      }
    };
    if (you === dealer) {
      for (const p of players) {
        if (p.seat === you) continue;
        const value = p.value ?? evaluate(closed(p.did === 'draw' ? 'draw' : 'stay'));
        sum += p.amount! * (against(value, stayed) - against(value, drawn));
      }
    } else {
      const other = evaluate(closed(null));
      sum += against(drawn, other) - against(stayed, other);
    }
  }
  return sum;
}

/** The computer player's choice, from what its seat may see and nothing else. */
export function think(view: View, level: Level, random: Random): Action {
  const { legal, players, you } = view;
  const plan = PLANS[level];
  const chance = (p: number) => random(1000) < p * 1000;
  if (legal!.amount) {
    const { min, max } = legal!.amount;
    return { type: 'amount', amount: Math.min(max, min * (1 + random(3))) };
  }
  if (legal!.open.length > 0) return { type: 'open', cards: legal!.open.slice(0, 1) };
  const { reveal } = legal!;
  if (reveal.length > 0 && chance(plan.look)) return { type: 'reveal', seats: reveal };
  const right = plan.trials > 0 ? gain(view, plan.trials, random) > 0 : byPoints(players.find((p) => p.seat === you)!.value!, plan.draw);
  return { type: right !== chance(plan.slip) ? 'draw' : 'stay' };
}
