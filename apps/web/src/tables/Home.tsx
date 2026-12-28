import { useEffect, useState } from 'react';
import { GameIcon } from '../GameIcon.tsx';
import type { MessageKey } from '../messages.ts';
import { NicknameButton } from '../nickname.tsx';
import { useOnline } from '../pwa.ts';
import { go } from '../router.ts';
import { useSettings } from '../settings.tsx';
import { Confirm } from '../ui.tsx';
import type { TableDef } from './def.ts';
import { Rules } from './TableScreen.tsx';
import { tableGames, type TableRecord } from './records.ts';

/** The first screen of a card game: tables on this device, ways to play and the rules in short. */
export function TableHome<H, O, A, V>({ def }: { def: TableDef<H, O, A, V> }) {
  const { t, settings } = useSettings();
  const online = useOnline();
  const [tables, setTables] = useState<TableRecord[]>([]);
  const [deleting, setDeleting] = useState<string | null>(null);
  const load = () => tableGames.list().then((all) => setTables(all.filter((g) => g.game === def.id && !g.table.closed)), () => undefined);
  useEffect(() => void load(), [def.id]);
  const date = new Intl.DateTimeFormat(settings.lang === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const item = (path: string, label: MessageKey) => <button onClick={() => go(path)}><span>{t(label)}</span><span aria-hidden="true">›</span></button>;
  return (
    <main className="home">
      <button className="btn quiet to-hub" onClick={() => go('')}>‹ {t('allGames')}</button>
      <header><GameIcon id={def.id} /><div><h1>{t(def.name)}</h1></div><NicknameButton /></header>
      <nav className="menu">{item(`${def.id}/ai`, 'playAi')}{item(`${def.id}/online`, 'playOthers')}</nav>
      {tables.length > 0 && (
        <section>
          <h2 className="list-title">{t('openTables')}</h2>
          <ul className="games">
            {tables.map((g) => (
              <li key={g.id}>
                <button className="game-link" onClick={() => go(`${def.id}/game/${g.id}`)}><strong>{t('tableOf', { n: g.table.seats.filter(Boolean).length })}</strong><small>{t(def.words?.handNo ?? 'handNo', { n: Math.max(1, g.table.hands) })} · {date.format(g.updatedAt)}</small></button>
                <button className="btn quiet" onClick={() => setDeleting(g.id)}>{t('delete')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Rules def={def} />
      {!online && <p className="note">{t('offlineNow')}</p>}
      {deleting && <Confirm text={t('confirmDelete')} action={t('delete')} onClose={() => setDeleting(null)} onConfirm={() => { void tableGames.remove(deleting).then(load); setDeleting(null); }} />}
    </main>
  );
}
