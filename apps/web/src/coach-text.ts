import type { Fact } from '@go-sensei/coach';
import { pointLabel, type Point } from '@go-sensei/rules';
import type { MessageKey } from './messages.ts';

type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

const factText = (t: Translate, f: Fact) => t(`fact-${f.kind}`, 'stones' in f ? { n: f.stones } : 'groups' in f ? { n: f.groups } : {});

/** Joins proven facts into one sentence, or says plainly that no simple reason was found. */
export const reasons = (t: Translate, facts: readonly Fact[]) => (facts.length > 0 ? facts.map((f) => factText(t, f)).join(' · ') : t('noReason'));
export const moveName = (t: Translate, move: Point | 'pass', size: number) => (move === 'pass' ? t('pass') : pointLabel(move, size));
/** Whole points: a short search is not more precise than that. */
export const leadText = (t: Translate, lead: number) => (Math.abs(lead) < 0.75 ? t('leadEven') : t(lead > 0 ? 'leadBlack' : 'leadWhite', { n: Math.round(Math.abs(lead)) || 1 }));
