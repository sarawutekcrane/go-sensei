import { useState } from 'react';
import type { Side } from '@go-sensei/board';
import type { MessageKey } from '../messages.ts';
import { useOnline } from '../pwa.ts';
import { go } from '../router.ts';
import { problemText } from '../screens/Rooms.tsx';
import { useSettings } from '../settings.tsx';
import { Choice, Page } from '../ui.tsx';
import { LEVELS, type BoardDef } from './def.ts';
import { DisplayOptions } from './Frame.tsx';
import { useOptions, type Options } from './options.ts';
import { boardGames, createBoardRecord } from './records.ts';

const STANDARD = [300, 600, 1800];
const LONGEST = 180;

function TimeChoice({ time, onChange }: { time: number | null; onChange: (t: number | null) => void }) {
  const { t } = useSettings();
  const [custom, setCustom] = useState(time !== null && !STANDARD.includes(time));
  const minutes = Math.round((time ?? 900) / 60);
  const set = (n: number) => onChange(Math.min(LONGEST, Math.max(1, Math.round(n) || 1)) * 60);
  return (
    <>
      <Choice<number> label={t('timeLimit')} value={custom ? -1 : time ?? 0} onChange={(v) => { setCustom(v === -1); onChange(v === -1 ? minutes * 60 : v || null); }}
        options={[{ value: 0, text: t('noTimeLimit') }, ...STANDARD.map((s) => ({ value: s, text: t('minutes', { n: s / 60 }) })), { value: -1, text: t('customTime') }]} />
      {custom && (
        <div className="field" role="group" aria-label={t('minutesEach')}>
          <span>{t('minutesEach')}</span>
          <span className="stepper">
            <button className="btn" aria-label="−1" onClick={() => set(minutes - 1)}>−</button>
            <input className="number" type="number" inputMode="numeric" min={1} max={LONGEST} aria-label={t('minutesEach')} value={minutes} onChange={(e) => set(Number(e.target.value))} />
            <button className="btn" aria-label="+1" onClick={() => set(minutes + 1)}>+</button>
          </span>
        </div>
      )}
      {time !== null && <p className="help">{t('timeSimple')}</p>}
    </>
  );
}

export function BoardSetup<S, M>({ def, mode }: { def: BoardDef<S, M>; mode: 'ai' | 'local' | 'online' }) {
  const { t } = useSettings();
  const { options, change } = useOptions(def.id);
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const { side, time, level, auto, grace, speed } = options;

  const start = async () => {
    const mine: Side = side === 'random' ? (Math.random() < 0.5 ? 0 : 1) : side;
    setProblem(null);
    setBusy(true);
    try {
      if (mode === 'online') return go(`${def.id}/online/${await def.rooms.create({ settings: { time, grace }, first: mine, open })}`);
      const record = createBoardRecord(def.id, time, mode === 'ai' ? { human: mine, level: level === 'auto' ? auto.level : level, adaptive: level === 'auto' } : null);
      await boardGames.save(record);
      go(`${def.id}/game/${record.id}`);
    } catch (e) {
      setProblem(mode === 'online' ? problemText(e) : 'saveFailed');
      setBusy(false);
    }
  };

  return (
    <Page back={mode === 'online' ? `${def.id}/online` : def.id} title={t(mode === 'ai' ? 'playAi' : mode === 'online' ? 'createRoom' : 'localTwo')}>
      <div className="form">
        {mode === 'online' && !online && <p className="alert" role="alert">{t('onlineNeedsNet')}</p>}
        {mode === 'ai' && (
          <>
            <Choice<Options['level']> label={t('level')} value={level} onChange={(v) => change({ level: v })}
              options={[...LEVELS.map((l) => ({ value: l, text: String(l), sub: t(`level${l}`) })), { value: 'auto' as const, text: t('levelAuto') }]} />
            <p className="help">{level === 'auto' ? t('levelAutoHelp', { n: auto.level }) : t('levelPlain')}</p>
            <Choice<Options['speed']> label={t('aiSpeed')} value={speed} onChange={(v) => change({ speed: v })}
              options={[{ value: 'fast', text: t('speedFast') }, { value: 'normal', text: t('speedNormal') }, { value: 'slow', text: t('speedSlow') }]} />
          </>
        )}
        {mode !== 'local' && (
          <Choice<Options['side']> label={t('yourSide')} value={side} onChange={(v) => change({ side: v })}
            options={[{ value: 0, text: t(def.sides[0]), sub: t('movesFirst') }, { value: 1, text: t(def.sides[1]) }, { value: 'random', text: t('randomColor') }]} />
        )}
        <TimeChoice time={time} onChange={(v) => change({ time: v })} />
        {time !== null && mode !== 'online' && <p className="help">{mode === 'ai' && `${t('timeAi')} `}{t('timePauses')}</p>}
        {mode === 'online' && (
          <>
            {time !== null && <p className="help">{t('timeOnline')}</p>}
            <label className="field"><span>{t('graceTitle')}</span>
              <select value={grace ?? 0} onChange={(e) => change({ grace: Number(e.target.value) || null })}>
                {[60, 180, 300, 600].map((n) => <option key={n} value={n}>{t('minutes', { n: n / 60 })}</option>)}
                <option value={0}>{t('noWaitLimit')}</option>
              </select>
            </label>
            <p className="help">{t('graceHelp')}</p>
            <label className="toggle"><span>{t('makeOpen')}</span><input type="checkbox" role="switch" checked={open} onChange={(e) => setOpen(e.target.checked)} /></label>
            <p className="help">{t('makeOpenHelp')}</p>
          </>
        )}
        <details className="rules"><summary>{t('boardLook')}</summary><div className="form"><DisplayOptions options={options} change={change} toggles={def.toggles} /></div></details>
        {problem && <p className="alert" role="alert">{t(problem)}</p>}
        <div className="form-action"><button className="btn primary big" disabled={busy} onClick={start}>{t(mode !== 'online' ? 'start' : busy ? 'connecting' : 'createRoom')}</button></div>
      </div>
    </Page>
  );
}
