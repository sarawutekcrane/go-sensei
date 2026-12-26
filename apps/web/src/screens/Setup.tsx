import { useState } from 'react';
import { HANDICAP_KOMI, RULE_PROFILES, maxHandicap, type BoardSize, type RuleSet } from '@go-sensei/rules';
import { go } from '../App.tsx';
import { useSettings } from '../settings.tsx';
import { createGame, saveGame } from '../storage.ts';
import { Choice, Page } from '../ui.tsx';

export function Setup() {
  const { t } = useSettings();
  const [size, setSize] = useState<BoardSize>(9);
  const [rules, setRules] = useState<RuleSet>('chinese');
  const [handicap, setHandicap] = useState(0);
  const [customKomi, setCustomKomi] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const komi = customKomi ?? (handicap > 0 ? HANDICAP_KOMI : RULE_PROFILES[rules].defaultKomi);
  const setKomi = (k: number) => setCustomKomi(Math.max(-50, Math.min(50, k)));

  const start = async () => {
    const game = createGame({ size, rules, komi, handicap });
    try {
      await saveGame(game);
      go(`game/${game.id}`);
    } catch {
      setFailed(true);
    }
  };

  return (
    <Page title={t('localTwo')}>
      <div className="form">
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
        {failed && <p className="alert" role="alert">{t('saveFailed')}</p>}
        <div className="form-action"><button className="btn primary big" onClick={start}>{t('start')}</button></div>
      </div>
    </Page>
  );
}
