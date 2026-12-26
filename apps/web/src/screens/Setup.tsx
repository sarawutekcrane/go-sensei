import { useEffect, useState } from 'react';
import { LEVELS, type EngineId, type Level } from '@go-sensei/ai';
import { HANDICAP_KOMI, RULE_PROFILES, maxHandicap, type BoardSize, type Color, type RuleSet, type TimeControl } from '@go-sensei/rules';
import { installState } from '../ai/engine-store.ts';
import { go } from '../App.tsx';
import type { MessageKey } from '../messages.ts';
import { createRoom } from '../online.ts';
import { useSettings } from '../settings.tsx';
import { createGame, saveGame } from '../storage.ts';
import { TimeChoice } from '../Clock.tsx';
import { problemText } from './Online.tsx';
import { Choice, CoachChoice, Page } from '../ui.tsx';

export function Setup({ mode }: { mode: 'local' | 'ai' | 'online' }) {
  const { t } = useSettings();
  const [size, setSize] = useState<BoardSize>(9);
  const [rules, setRules] = useState<RuleSet>('chinese');
  const [handicap, setHandicap] = useState(0);
  const [customKomi, setCustomKomi] = useState<number | null>(null);
  const [human, setHuman] = useState<Color | 'random'>('B');
  const [level, setLevel] = useState<Level>(1);
  const [engine, setEngine] = useState<EngineId>('light');
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    if (mode !== 'ai') return;
    installState().then((s) => {
      if (s !== 'installed') return;
      setInstalled(true);
      setEngine('katago');
    }, () => undefined);
  }, [mode]);
  const [time, setTime] = useState<TimeControl | null>(null);
  const [failed, setFailed] = useState(false);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [creating, setCreating] = useState(false);
  const komi = customKomi ?? (handicap > 0 ? HANDICAP_KOMI : RULE_PROFILES[rules].defaultKomi);
  const setKomi = (k: number) => setCustomKomi(Math.max(-50, Math.min(50, k)));

  const start = async () => {
    const seat = human === 'random' ? (Math.random() < 0.5 ? 'B' : 'W') : human;
    const config = { size, rules, komi, handicap, ...(time && { time }) };
    if (mode === 'online') {
      setProblem(null);
      setCreating(true);
      try {
        go(`online/${await createRoom(config, seat)}`);
      } catch (e) {
        setProblem(problemText(e));
        setCreating(false);
      }
      return;
    }
    const game = createGame(config, mode === 'ai'
      ? { human: seat, engine, level }
      : undefined);
    try {
      await saveGame(game);
      go(`game/${game.id}`);
    } catch {
      setFailed(true);
    }
  };

  return (
    <Page title={t(mode === 'ai' ? 'playAi' : mode === 'online' ? 'createRoom' : 'localTwo')}>
      <div className="form">
        {mode === 'ai' && (
          <>
            <Choice<EngineId> label={t('engine')} value={engine} onChange={setEngine} options={[
              { value: 'katago', text: 'KataGo', sub: t(installed ? 'engineInstalledShort' : 'engineNeedsInstall'), disabled: !installed },
              { value: 'light', text: t('lightName'), sub: t('lightSub') },
            ]} />
            <p className="help">{t(engine === 'katago' ? 'katagoHelp' : 'lightHelp')}</p>
            {!installed && <button className="btn" onClick={() => go('offline-ai')}>{t('goInstall')}</button>}
            <Choice<Level> label={t('level')} value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l, text: String(l), sub: t(`level${l}` as MessageKey) }))} />
            <p className="help">{t('levelHelp')}</p>
          </>
        )}
        {mode !== 'local' && <Choice<Color | 'random'> label={t('yourColor')} value={human} onChange={setHuman} options={[{ value: 'B', text: t('black') }, { value: 'W', text: t('white') }, { value: 'random', text: t('randomColor') }]} />}
        <Choice label={t('boardSize')} value={size} onChange={(s) => { setSize(s); setHandicap((h) => Math.min(h, maxHandicap(s))); }} options={[
          { value: 9, text: '9×9', sub: t('size9') }, { value: 13, text: '13×13', sub: t('size13') }, { value: 19, text: '19×19', sub: t('size19') },
        ]} />
        <Choice label={t('rules')} value={rules} onChange={setRules} options={[{ value: 'chinese', text: t('chinese') }, { value: 'japanese', text: t('japanese') }]} />
        <p className="help">{t(rules === 'chinese' ? 'chineseHelp' : 'japaneseHelp')}</p>
        <label className="field">
          <span>{t('handicap')}</span>
          <select value={handicap} onChange={(e) => setHandicap(Number(e.target.value))}>
            <option value={0}>{t('handicapNone')}</option>
            {Array.from({ length: maxHandicap(size) - 1 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {handicap > 0 && <p className="help">{t('handicapHelp')}</p>}
        <div className="field" role="group" aria-label={t('komi')}>
          <span>{t('komi')}</span>
          <span className="stepper">
            <button className="btn" aria-label="−0.5" onClick={() => setKomi(komi - 0.5)}>−</button>
            <output data-testid="komi">{komi}</output>
            <button className="btn" aria-label="+0.5" onClick={() => setKomi(komi + 0.5)}>+</button>
          </span>
        </div>
        <p className="help">{t('komiHelp')} {t('lockedRules')}</p>
        <TimeChoice value={time} onChange={setTime} mode={mode} />
        {mode !== 'online' && <CoachChoice />}
        {failed && <p className="alert" role="alert">{t('saveFailed')}</p>}
        {problem && <p className="alert" role="alert">{t(problem)}</p>}
        <div className="form-action"><button className="btn primary big" disabled={creating} onClick={start}>{t(mode !== 'online' ? 'start' : creating ? 'connecting' : 'createRoom')}</button></div>
      </div>
    </Page>
  );
}
