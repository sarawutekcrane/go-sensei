import { useEffect, useState } from 'react';
import { go } from '../App.tsx';
import { useSettings } from '../settings.tsx';
import { deleteGame, listGames, type GameRecord } from '../storage.ts';
import { Confirm, Page, useResultText } from '../ui.tsx';

export function History() {
  const { t, settings } = useSettings();
  const resultText = useResultText();
  const [games, setGames] = useState<GameRecord[] | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const refresh = () => listGames().then(setGames, () => setGames([]));
  useEffect(() => { refresh(); }, []);
  const date = new Intl.DateTimeFormat(settings.lang === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <Page title={t('history')}>
      {games?.length === 0 && <p className="help">{t('noGames')}</p>}
      <ul className="games">
        {games?.map((g) => (
          <li key={g.id}>
            <button className="game-link" onClick={() => go(`game/${g.id}`)}>
              <strong>{resultText(g.result)}</strong>
              <span>{g.ai ? `${t('playAi')} · ` : ''}{g.config.size}×{g.config.size} · {t(g.config.rules)} · {t('rowKomi')} {g.config.komi}</span>
              <small>{date.format(g.updatedAt)}</small>
            </button>
            <button className="btn quiet" onClick={() => setDeleting(g.id)}>{t('delete')}</button>
          </li>
        ))}
      </ul>
      {deleting && <Confirm text={t('confirmDelete')} action={t('delete')} onClose={() => setDeleting(null)}
        onConfirm={() => { deleteGame(deleting).then(refresh); setDeleting(null); }} />}
    </Page>
  );
}
