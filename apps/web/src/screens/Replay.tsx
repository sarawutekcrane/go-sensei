import { useMemo, useState } from 'react';
import { applyAction, replay } from '@go-sensei/rules';
import { go } from '../router.ts';
import { Board } from '../Board.tsx';
import { MatchLayout, ZoomButtons } from '../MatchLayout.tsx';
import { useSettings } from '../settings.tsx';
import type { GameRecord } from '../storage.ts';

export function Replay({ record }: { record: GameRecord }) {
  const { t } = useSettings();
  const states = useMemo(() => {
    const out = [replay(record.config, [])];
    for (const a of record.actions) out.push(applyAction(out[out.length - 1]!, a));
    return out;
  }, [record.id, record.actions.length]);
  const end = states.length - 1;
  const [at, setAt] = useState(0);
  const state = states[at]!;
  const { size } = record.config;

  return (
    <MatchLayout toolsFirst back={record.result ? `game/${record.id}` : 'history'} state={state} ai={record.ai} board={
      <Board size={size} board={state.board} label={t('replayAt', { n: at, m: end })} lastMove={state.lastMove} />
    } tools={(zoom) => (
      <>
        <button className="btn" disabled={at === 0} onClick={() => setAt(at - 1)}>{t('prev')}</button>
        <button className="btn" disabled={at === end} onClick={() => setAt(at + 1)}>{t('next')}</button>
        {size > 9 && <ZoomButtons zoom={zoom} />}
      </>
    )} menu={(close) => <button className="btn" onClick={() => { close(); go(`game/${record.id}`); }}>{t(record.result ? 'backToResult' : 'continueHere')}</button>}>
      <label className="replay"><span>{t('replayAt', { n: at, m: end })}</span>
        <input type="range" min={0} max={end} value={at} onChange={(e) => setAt(Number(e.target.value))} /></label>
    </MatchLayout>
  );
}
