import { useEffect, useState } from 'react';
import { replay, type GameState } from '@go-sensei/rules';
import { go } from '../router.ts';
import { Board } from '../Board.tsx';
import { GameIcon } from '../GameIcon.tsx';
import { ONLINE_URL } from '../env.ts';
import { NicknameButton } from '../nickname.tsx';
import { useOnline } from '../pwa.ts';
import { useSettings } from '../settings.tsx';
import { listGames, type GameRecord } from '../storage.ts';

export function GoHome() {
  const { t } = useSettings();
  const online = useOnline();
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
        <div><h1>{t('goGame')}</h1></div><NicknameButton />
      </header>
      {current && (
        <button className="continue" onClick={() => go(`game/${current.record.id}`)}>
          <Board size={current.state.config.size} board={current.state.board} label="" />
          <span><strong>{t('continueGame')}</strong>
            <small>{current.record.ai && `${t('playAi')} · `}{current.record.config.size}×{current.record.config.size} · {t(current.record.config.rules)} · {t('moveNo', { n: current.record.actions.length + 1 })}</small></span>
        </button>
      )}
      <nav className="menu">
        {([['ai', 'playAi'], ['local', 'localTwo'], ...(ONLINE_URL ? [['online', 'playFriend'] as const] : []), ['history', 'history']] as const).map(([to, label]) => <button key={to} onClick={() => go(to)}><span>{t(label)}</span><span aria-hidden="true">›</span></button>)}
      </nav>
      {!online && <p className="note">{t('goNeedsNet')}</p>}
    </main>
  );
}
