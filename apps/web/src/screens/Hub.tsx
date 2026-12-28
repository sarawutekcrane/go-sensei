import { useEffect, useState } from 'react';
import { CAN_SIGN_IN, useMember } from '../account/auth.ts';
import { boardGames } from '../boards/records.ts';
import { GameIcon } from '../GameIcon.tsx';
import { GAMES, type GameId } from '../games.ts';
import { NicknameButton } from '../nickname.tsx';
import { useOnline } from '../pwa.ts';
import { go } from '../router.ts';
import { tableGames } from '../tables/records.ts';
import { useSettings } from '../settings.tsx';
import { listGames } from '../storage.ts';

/** Games with something unfinished on this device. Each game's own first screen continues it. */
function useUnfinished(): ReadonlySet<GameId> {
  const [games, setGames] = useState<ReadonlySet<GameId>>(new Set());
  useEffect(() => {
    let live = true;
    const found = Promise.all([
      listGames().then((all): GameId[] => (all.some((g) => !g.result && !g.imported) ? ['go'] : []), () => []),
      boardGames.list().then((all) => all.filter((g) => !g.result).map((g) => g.game), () => []),
      tableGames.list().then((all) => all.filter((g) => !g.table.closed).map((g) => g.game), () => []),
    ]);
    void found.then((all) => { if (live) setGames(new Set(all.flat())); });
    return () => { live = false; };
  }, []);
  return games;
}

export function Hub() {
  const { t } = useSettings();
  const member = useMember();
  const online = useOnline();
  const unfinished = useUnfinished();
  return (
    <main className="home hub">
      <header>
        <h1>EinsUn Game Center</h1>
        <button className="btn icon" aria-label={t('settings')} onClick={() => go('settings')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2" /><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" /><circle cx="12" cy="12" r="6.6" /></svg>
        </button>
      </header>
      <NicknameButton />
      <ul className="game-grid">
        {GAMES.filter((g) => g.open).map(({ id, name }) => (
          <li key={id}>
            <button className="game-tile" onClick={() => go(id)}>
              <span className="tile-art"><GameIcon id={id} />{unfinished.has(id) && <i className="badge" role="img" aria-label={t('hasGame')} />}</span>
              <strong>{t(name)}</strong>
            </button>
          </li>
        ))}
      </ul>
      {CAN_SIGN_IN && (
        <nav className="menu">
          <button onClick={() => go('account')}><span>{t(member ? 'account' : 'signInTitle')}</span><span aria-hidden="true">›</span></button>
          {member && <button onClick={() => go('friends')}><span>{t('friends')}</span><span aria-hidden="true">›</span></button>}
          <button onClick={() => go('ranking')}><span>{t('leaderboard')}</span><span aria-hidden="true">›</span></button>
        </nav>
      )}
      {!online && <p className="note">{t('offlineNow')}</p>}
    </main>
  );
}
