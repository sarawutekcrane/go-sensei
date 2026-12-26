import { useEffect, useState } from 'react';
import { areaOf, type Advice } from '@go-sensei/coach';
import type { GameState } from '@go-sensei/rules';
import { askCoach } from './ai/coach.ts';
import { go } from './App.tsx';
import { leadText, moveName, reasons } from './coach-text.ts';
import { useSettings } from './settings.tsx';

const LETTERS = ['A', 'B', 'C'];
type Hint = { state: GameState; advice: Advice | 'thinking' | 'failed' };

/** On-demand hints for one position. A hint disappears, and its search stops, as soon as the position changes. */
export function useHint(state: GameState, allowed = true) {
  const { settings } = useSettings();
  const { profile } = settings;
  const coach = allowed ? settings.coach : 'off';
  const [hint, setHint] = useState<Hint | null>(null);
  const [control, setControl] = useState<AbortController | null>(null);
  useEffect(() => () => control?.abort(), [control, state, coach]);
  const current = coach !== 'off' && hint?.state === state ? hint : null;

  const ask = () => {
    if (coach === 'off') return;
    const c = new AbortController();
    setControl(c);
    setHint({ state, advice: 'thinking' });
    askCoach(state, profile, c.signal).then((advice) => {
      if (!c.signal.aborted) setHint({ state, advice });
    }, () => {
      if (!c.signal.aborted) setHint({ state, advice: 'failed' });
    });
  };
  const advice = current && typeof current.advice === 'object' ? current.advice : null;
  const labels = coach === 'full' && advice ? advice.candidates.flatMap((c, k) => (c.move === 'pass' ? [] : [{ ...c.move, text: LETTERS[k]! }])) : [];
  return { current, labels, ask, close: () => { control?.abort(); setHint(null); }, on: coach !== 'off' };
}

export function HintPanel({ hint: { current, close }, size }: { hint: ReturnType<typeof useHint>; size: number }) {
  const { t, settings, update } = useSettings();
  if (!current) return null;
  const { advice } = current;
  const best = typeof advice === 'object' ? advice.candidates[0]! : null;
  return (
    <div className="notice coach" role="status" data-testid="coach">
      {advice === 'thinking' ? <p>{t('coachThinking')}</p> : advice === 'failed' ? (
        <><p>{t('coachNeedsEngine')}</p><button className="btn" onClick={() => go('offline-ai')}>{t('goInstall')}</button></>
      ) : settings.coach === 'hint' ? (
        <>
          <p><strong>{best!.move === 'pass' ? t('hintPass') : t('hintArea', { a: t(`area-${areaOf(best!.move, size)}`) })}</strong> {best!.facts.length > 0 && t('hintLook', { r: t(`theme-${best!.facts[0]!.kind}`) })}</p>
          <button className="btn" onClick={() => update({ coach: 'full' })}>{t('showMoves')}</button>
        </>
      ) : (
        <ol className="candidates">
          {advice.candidates.map((c, k) => (
            <li key={k}><strong>{LETTERS[k]} {moveName(t, c.move, size)}</strong> {k > 0 && `(${c.loss < 0.75 ? t('lossNone') : t('lossAbout', { n: Math.round(c.loss) || 1 })}) `}{reasons(t, c.facts)}</li>
          ))}
        </ol>
      )}
      {typeof advice === 'object' && settings.coach === 'full' && <p className="help">{leadText(t, advice.lead)} · {t('estimateNote')}</p>}
      <button className="btn quiet" onClick={close}>{t('close')}</button>
    </div>
  );
}

