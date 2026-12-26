import { useEffect, useState } from 'react';
import { GameIcon } from '../GameIcon.tsx';
import type { MessageKey } from '../messages.ts';
import { useOnline } from '../pwa.ts';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { Confirm } from '../ui.tsx';
import type { BoardDef } from './def.ts';
import { boardGames, type BoardRecord } from './records.ts';

/** The first screen of a board game: unfinished games, ways to play and the rules in short. */
export function BoardHome<S, M>({ def }: { def: BoardDef<S, M> }) {
  const { t, settings } = useSettings();
  const online = useOnline();
  const [games, setGames] = useState<BoardRecord[]>([]);
  const [deleting, setDeleting] = useState<string | null>(null);
  const load = () => boardGames.list().then((all) => setGames(all.filter((g) => g.game === def.id && !g.result)), () => undefined);
  useEffect(() => void load(), [def.id]);
  const date = new Intl.DateTimeFormat(settings.lang === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const item = (path: string, label: MessageKey) => <button onClick={() => go(path)}><span>{t(label)}</span><span aria-hidden="true">›</span></button>;
  return (
    <main className="home">
      <button className="btn quiet to-hub" onClick={() => go('')}>‹ {t('allGames')}</button>
      <header><GameIcon id={def.id} /><div><h1>{t(def.name)}</h1></div></header>
      <nav className="menu">
        {item(`${def.id}/ai`, 'playAi')}
        {item(`${def.id}/local`, 'localTwo')}
        {item(`${def.id}/online`, 'playFriend')}
      </nav>
      {games.length > 0 && (
        <section>
          <h2 className="list-title">{t('unfinished')}</h2>
          <ul className="games">
            {games.map((g) => (
              <li key={g.id}>
                <button className="game-link" onClick={() => go(`${def.id}/game/${g.id}`)}><strong>{g.ai ? `AI · ${t('level')} ${g.ai.level}` : t('localTwo')}</strong><small>{t('moveNo', { n: g.moves.length + 1 })} · {date.format(g.updatedAt)}</small></button>
                <button className="btn quiet" onClick={() => setDeleting(g.id)}>{t('delete')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <details className="rules"><summary>{t('howToPlay')}</summary>{def.rules.map((k) => <p key={k}>{t(k)}</p>)}</details>
      <nav className="menu">{item(`settings/${def.id}`, 'settings')}</nav>
      {!online && <p className="note">{t('offlineNow')}</p>}
      {deleting && <Confirm text={t('confirmDelete')} action={t('delete')} onClose={() => setDeleting(null)} onConfirm={() => { void boardGames.remove(deleting).then(load); setDeleting(null); }} />}
    </main>
  );
}
