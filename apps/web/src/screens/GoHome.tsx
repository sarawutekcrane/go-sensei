import { useEffect, useState } from 'react';
import { replay, type GameState } from '@go-sensei/rules';
import { go } from '../router.ts';
import { Board } from '../Board.tsx';
import { GameIcon } from '../GameIcon.tsx';
import type { MessageKey } from '../messages.ts';
import { ONLINE_URL } from '../env.ts';
import { useOnline, usePwa } from '../pwa.ts';
import { useSettings } from '../settings.tsx';
import { listGames, type GameRecord } from '../storage.ts';

const MENU: { key: MessageKey; to: string }[] = [{ key: 'learn', to: 'learn' }, { key: 'puzzles', to: 'puzzles' }, { key: 'offlineAi', to: 'offline-ai' }, { key: 'history', to: 'history' }, { key: 'settings', to: 'settings/go' }];

export function GoHome() {
  const { t } = useSettings();
  const online = useOnline();
  const { offline } = usePwa();
  const [current, setCurrent] = useState<{ record: GameRecord; state: GameState } | null>(null);
  useEffect(() => {
    let live = true;
    listGames().then((games) => {
      const record = games.find((g) => !g.result && !g.imported);
      if (live && record) setCurrent({ record, state: replay(record.config, record.actions) });
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  return (
    <main className="home">
      <button className="btn quiet to-hub" onClick={() => go('')}>‹ {t('allGames')}</button>
      <header>
        <GameIcon id="go" />
        <div><h1>{t('goGame')}</h1><p>{t('tagline')}</p></div>
      </header>
      {current && (
        <button className="continue" onClick={() => go(`game/${current.record.id}`)}>
          <Board size={current.state.config.size} board={current.state.board} coordinates={false} label="" />
          <span><strong>{t('continueGame')}</strong>
            <small>{current.record.ai && `${t('playAi')} · `}{current.record.config.size}×{current.record.config.size} · {t(current.record.config.rules)} · {t('moveNo', { n: current.record.actions.length + 1 })}</small></span>
        </button>
      )}
      <button className="btn primary big" onClick={() => go('ai')}>{t('playAi')}</button>
      <button className="btn big" onClick={() => go('local')}>{t('localTwo')}</button>
      {ONLINE_URL && <button className="btn big" onClick={() => go('online')}>{t('playFriend')}</button>}
      <nav className="menu">
        {MENU.map(({ key, to }) => <button key={key} onClick={() => go(to)}><span>{t(key)}</span><span aria-hidden="true">›</span></button>)}
      </nav>
      {!ONLINE_URL && <p className="note"><strong>{t('soon')}:</strong> {t('playFriend')}</p>}
      <p className="note">{!online ? t('offlineNow') : offline.includes('go') ? t('offlineReady') : t('prototype')}</p>
    </main>
  );
}
