import { useEffect, useMemo, useRef, useState } from 'react';
import { findMistakes, type Mistake, type PositionNote } from '@go-sensei/coach';
import { reviewGame } from './ai/coach.ts';
import { go } from './router.ts';
import { leadText, moveName, reasons } from './coach-text.ts';
import { useSettings } from './settings.tsx';
import { saveGame, type GameRecord } from './storage.ts';
import { useColorName } from './ui.tsx';

/** Runs a review on request and keeps it with the game, so opening it again costs nothing. */
export function useReview(record: GameRecord) {
  const [notes, setNotes] = useState(record.review?.length === record.actions.length + 1 ? record.review : null);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  const start = () => {
    const control = new AbortController();
    job.current = control;
    setFailed(false);
    setProgress(0);
    reviewGame(record.config, record.actions, (p) => !control.signal.aborted && setProgress(p), control.signal).then((review) => {
      setNotes(review);
      return saveGame({ ...record, review });
    }).catch(() => {
      if (!control.signal.aborted) setFailed(true);
    }).finally(() => setProgress(null));
  };
  const mistakes = useMemo(() => (notes ? findMistakes(record.config, record.actions, notes) : []), [notes]);
  return { notes, mistakes, progress, failed, start, cancel: () => job.current?.abort() };
}

const W = 320;
const H = 96;

/** Estimated score through the game: above the middle line Black leads, below it White. Tapping moves the replay. */
function LeadChart({ notes, mistakes, at, onSeek }: { notes: readonly (PositionNote | null)[]; mistakes: readonly Mistake[]; at: number; onSeek: (n: number) => void }) {
  const { t } = useSettings();
  const name = useColorName();
  const top = Math.min(60, Math.max(10, ...notes.map((n) => Math.abs(n?.lead ?? 0)))); // One lost game does not flatten the rest.
  const last = Math.max(1, notes.length - 1);
  const x = (i: number) => 6 + (i / last) * (W - 12);
  const y = (lead: number) => H / 2 - (Math.max(-top, Math.min(top, lead)) / top) * (H / 2 - 8);
  const line = notes.flatMap((n, i) => (n ? [`${x(i).toFixed(1)},${y(n.lead).toFixed(1)}`] : [])).join(' ');
  const scale = Math.round(top);
  return (
    <figure className="lead">
      <figcaption>{t('leadChart')}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('leadChart')} data-testid="lead-chart"
        onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSeek(Math.max(0, Math.min(last, Math.round((((e.clientX - r.left) / r.width) * W - 6) / (W - 12) * last)))); }}>
        <line x1="6" x2={W - 6} y1={H / 2} y2={H / 2} stroke="var(--line)" />
        <text x="6" y="10">{name('B')} +{scale}</text>
        <text x="6" y={H - 3}>{name('W')} +{scale}</text>
        <line x1={x(at)} x2={x(at)} y1="0" y2={H} stroke="var(--muted)" />
        <polyline points={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />
        {mistakes.map((m) => <circle key={m.index} cx={x(m.index)} cy={y(notes[m.index]!.lead)} r="4" fill="var(--accent-strong)" stroke="var(--bg)" strokeWidth="2" />)}
      </svg>
    </figure>
  );
}

export function ReviewPanel({ review, size, at, numberOf, onSeek }: { review: ReturnType<typeof useReview>; size: number; at: number; numberOf: (index: number) => number; onSeek: (n: number) => void }) {
  const { t } = useSettings();
  const name = useColorName();
  const { notes, mistakes, progress, failed, start, cancel } = review;
  if (progress !== null) return <div className="notice"><label className="progress">{t('reviewing', { p: Math.floor(progress * 100) })}<progress value={progress} /></label><button className="btn" onClick={cancel}>{t('cancel')}</button></div>;
  if (!notes) {
    return (
      <>
        <button className="btn primary" onClick={start}>{t('reviewGame')}</button>
        {failed && <div className="notice" role="alert"><p>{t('coachNeedsEngine')}</p><button className="btn" onClick={() => go('offline-ai')}>{t('goInstall')}</button></div>}
      </>
    );
  }
  const here = mistakes.find((m) => m.index === at);
  const lead = notes[at]?.lead;
  return (
    <>
      <p className="help" role="status">{lead === undefined ? '' : `${leadText(t, lead)} · `}{t('estimateNote')}</p>
      <LeadChart notes={notes} mistakes={mistakes} at={at} onSeek={onSeek} />
      {here && (
        <div className="notice coach" data-testid="mistake">
          <p><strong>{t('mistakeAt', { n: numberOf(here.index), c: name(here.color), p: moveName(t, here.played, size), l: Math.round(here.loss) })}</strong> {here.trouble.length > 0 && reasons(t, here.trouble)}</p>
          <p>{t('better', { p: moveName(t, here.best, size) })} {reasons(t, here.why)}</p>
        </div>
      )}
      <h2 className="list-title">{t('mistakes')}</h2>
      {mistakes.length === 0 && <p className="help">{t('noMistakes')}</p>}
      <ul className="mistakes">
        {mistakes.map((m) => (
          <li key={m.index}><button className="btn" aria-pressed={m.index === at} onClick={() => onSeek(m.index)}>{t('mistakeRow', { n: numberOf(m.index), c: name(m.color), p: moveName(t, m.played, size), l: Math.round(m.loss) })}</button></li>
        ))}
      </ul>
    </>
  );
}
