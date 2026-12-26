import { useEffect, useState } from 'react';
import { newGame, play, replay, type GameState } from '@go-sensei/rules';
import { go } from '../App.tsx';
import { Board } from '../Board.tsx';
import type { MessageKey } from '../messages.ts';
import { useOnline, usePwa } from '../pwa.ts';
import { useSettings } from '../settings.tsx';
import { listGames, type GameRecord } from '../storage.ts';

const OPENING = [[6, 2], [2, 6], [6, 6], [2, 2], [4, 6], [2, 4], [6, 4], [4, 2], [5, 2], [4, 3], [5, 3], [4, 4], [5, 5]] as const;
const sample: GameState = OPENING.reduce((g, [x, y]) => play(g, x, y), newGame({ size: 9, rules: 'chinese', komi: 7.5, handicap: 0 }));

const MENU: { key: MessageKey; to?: string }[] = [
  { key: 'localTwo', to: 'local' }, { key: 'history', to: 'history' }, { key: 'settings', to: 'settings' },
  { key: 'playAi' }, { key: 'offlineAi' }, { key: 'playFriend' }, { key: 'learn' }, { key: 'puzzles' },
];

export function Home() {
  const { t } = useSettings();
  const online = useOnline();
  const { shellReady } = usePwa();
  const [current, setCurrent] = useState<{ record: GameRecord; state: GameState } | null>(null);
  useEffect(() => {
    let live = true;
    listGames().then((games) => {
      const record = games.find((g) => !g.result);
      if (live && record) setCurrent({ record, state: replay(record.config, record.actions) });
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const shown = current?.state ?? sample;

  return (
    <main className="home">
      <section className="home-hero">
        <h1>Go Sensei</h1>
        <p>{t('tagline')}</p>
        <div className="home-board"><Board size={shown.config.size} board={shown.board} lastMove={shown.lastMove} coordinates={false} label="Go Sensei" /></div>
        {current && <button className="btn primary" onClick={() => go(`game/${current.record.id}`)}>{t('continueGame')}</button>}
      </section>
      <nav className="menu">
        {MENU.map(({ key, to }) => (
          <button key={key} disabled={!to} onClick={() => to && go(to)}><span>{t(key)}</span>{to ? <span aria-hidden="true">›</span> : <small>{t('soon')}</small>}</button>
        ))}
        <p className="note">{!online ? t('offlineNow') : shellReady ? t('offlineReady') : t('prototype')}</p>
      </nav>
    </main>
  );
}
