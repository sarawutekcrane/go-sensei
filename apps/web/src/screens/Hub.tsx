import { useEffect, useState } from 'react';
import { CAN_SIGN_IN, useMember } from '../account/auth.ts';
import { boardGames, type BoardRecord } from '../boards/records.ts';
import { GameIcon } from '../GameIcon.tsx';
import { GAMES, type GameId } from '../games.ts';
import { useOnline } from '../pwa.ts';
import { go } from '../router.ts';
import { tableGames, type TableRecord } from '../tables/records.ts';
import { useSettings } from '../settings.tsx';
import { listGames, type GameRecord } from '../storage.ts';

/** The latest unfinished Go game. Read without the rules engine, which belongs to the Go pack. */
function useGoGame() {
  const [game, setGame] = useState<GameRecord | null>(null);
  useEffect(() => {
    let live = true;
    listGames().then((all) => { if (live) setGame(all.find((g) => !g.result && !g.imported) ?? null); }, () => undefined);
    return () => { live = false; };
  }, []);
  return game;
}

/** The latest unfinished game of each board game other than Go. */
function useBoardGames() {
  const [games, setGames] = useState<BoardRecord[]>([]);
  useEffect(() => {
    let live = true;
    boardGames.list().then((all) => { if (live) setGames(all.filter((g) => !g.result)); }, () => undefined);
    return () => { live = false; };
  }, []);
  return (id: GameId) => games.find((g) => g.game === id);
}

/** The latest open table of each card game on this device. */
function useTables() {
  const [tables, setTables] = useState<TableRecord[]>([]);
  useEffect(() => {
    let live = true;
    tableGames.list().then((all) => { if (live) setTables(all.filter((g) => !g.table.closed)); }, () => undefined);
    return () => { live = false; };
  }, []);
  return (id: GameId) => tables.find((g) => g.game === id);
}

export function Hub() {
  const { t } = useSettings();
  const member = useMember();
  const online = useOnline();
  const current = useGoGame();
  const boards = useBoardGames();
  const tables = useTables();
  return (
    <main className="home hub">
      <header>
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="56" height="56" />
        <div><h1>EinsUn Game Center</h1><p>{t('hubTagline')}</p></div>
      </header>
      <ul className="game-cards">
        {GAMES.filter((g) => g.open).map(({ id, name, about }) => (
          <li key={id}>
            <button className="game-card" onClick={() => go(id)}>
              <GameIcon id={id} /><span><strong>{t(name)}</strong><small>{t(about)}</small></span><span aria-hidden="true">›</span>
            </button>
            {id === 'go' && current && (
              <button className="btn resume" onClick={() => go(`game/${current.id}`)}>
                {t('continueGame')} <small>{current.config.size}×{current.config.size} · {t('moveNo', { n: current.actions.length + 1 })}</small>
              </button>
            )}
            {[boards(id)].map((g) => g && (
              <button key={g.id} className="btn resume" onClick={() => go(`${id}/game/${g.id}`)}>
                {t('continueGame')} <small>{g.ai ? 'AI' : t('localTwo')} · {t('moveNo', { n: g.moves.length + 1 })}</small>
              </button>
            ))}
            {[tables(id)].map((g) => g && (
              <button key={g.id} className="btn resume" onClick={() => go(`${id}/game/${g.id}`)}>
                {t('continueGame')} <small>{t('handNo', { n: Math.max(1, g.table.hands) })}</small>
              </button>
            ))}
          </li>
        ))}
      </ul>
      {GAMES.some((g) => !g.open) && <section>
        <h2 className="list-title">{t('comingSoon')}</h2>
        <ul className="soon">
          {GAMES.filter((g) => !g.open).map(({ id, name, about }) => <li key={id}><GameIcon id={id} /><span><strong>{t(name)}</strong><small>{t(about)}</small></span></li>)}
        </ul>
      </section>}
      <nav className="menu">
        {CAN_SIGN_IN && <button onClick={() => go('account')}><span>{t(member ? 'account' : 'signInTitle')}</span><span aria-hidden="true">›</span></button>}
        {member && <button onClick={() => go('friends')}><span>{t('friends')}</span><span aria-hidden="true">›</span></button>}
        {CAN_SIGN_IN && <button onClick={() => go('ranking')}><span>{t('leaderboard')}</span><span aria-hidden="true">›</span></button>}
        <button onClick={() => go('settings')}><span>{t('settings')}</span><span aria-hidden="true">›</span></button></nav>
      {!online && <p className="note">{t('offlineNow')}</p>}
    </main>
  );
}
