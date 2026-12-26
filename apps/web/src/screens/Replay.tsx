import { useMemo, useState } from 'react';
import { applyAction, replay } from '@go-sensei/rules';
import { go } from '../router.ts';
import { Board } from '../Board.tsx';
import { ReviewPanel, useReview } from '../Review.tsx';
import { MatchLayout, ZoomButtons } from '../MatchLayout.tsx';
import { useSettings } from '../settings.tsx';
import { CoachChoice } from '../ui.tsx';
import type { GameRecord } from '../storage.ts';

export function Replay({ record }: { record: GameRecord }) {
  const { t, settings } = useSettings();
  const states = useMemo(() => {
    const out = [replay(record.config, [])];
    for (const a of record.actions) out.push(applyAction(out[out.length - 1]!, a));
    return out;
  }, [record.id, record.actions.length]);
  const end = states.length - 1;
  const [at, setAt] = useState(0);
  const state = states[at]!;
  const { size } = record.config;
  const review = useReview(record);
  const coach = settings.coach !== 'off' && end > 0;
  /** Move number as players count it; resuming after a count is not a move. */
  const numberOf = (index: number) => record.actions.slice(0, index + 1).filter((a) => a.type !== 'resume').length;
  const mistake = coach ? review.mistakes.find((m) => m.index === at) : undefined;
  const labels = mistake ? [mistake.best, mistake.played].flatMap((p, k) => (p === 'pass' ? [] : [{ ...p, text: k === 0 ? 'A' : '×' }])) : [];

  return (
    <MatchLayout toolsFirst back={record.result ? `game/${record.id}` : 'history'} variant={coach ? 'flow' : 'fixed'} state={state} ai={record.ai} board={
      <Board size={size} board={state.board} label={t('replayAt', { n: at, m: end })} coordinates={settings.coordinates} lastMove={state.lastMove} labels={labels} />
    } tools={(zoom) => (
      <>
        <button className="btn" disabled={at === 0} onClick={() => setAt(at - 1)}>{t('prev')}</button>
        <button className="btn" disabled={at === end} onClick={() => setAt(at + 1)}>{t('next')}</button>
        {size > 9 && <ZoomButtons zoom={zoom} />}
      </>
    )} menu={(close) => (
      <>
        <button className="btn" onClick={() => { close(); go(`game/${record.id}`); }}>{t(record.result ? 'backToResult' : 'continueHere')}</button>
        <CoachChoice />
      </>
    )}>
      <label className="replay"><span>{t('replayAt', { n: at, m: end })}</span>
        <input type="range" min={0} max={end} value={at} onChange={(e) => setAt(Number(e.target.value))} /></label>
      {coach && <ReviewPanel review={review} size={size} at={at} numberOf={numberOf} onSeek={setAt} />}
    </MatchLayout>
  );
}
