import { useEffect, useRef, useState } from 'react';
import { SgfError, fromSgf } from '@go-sensei/rules';
import { go } from '../router.ts';
import type { MessageKey } from '../messages.ts';
import { useSettings } from '../settings.tsx';
import { createGame, deleteGame, listGames, saveGame, type GameRecord } from '../storage.ts';
import { Confirm, Page, useResultText } from '../ui.tsx';

export function History() {
  const { t, settings } = useSettings();
  const resultText = useResultText();
  const [games, setGames] = useState<GameRecord[] | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [imported, setImported] = useState<{ id: string; notes: MessageKey[] } | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const importSgf = async (file: File) => {
    setImportError(null);
    setImported(null);
    try {
      const { config, actions, rulesAssumed, variationsSkipped } = fromSgf(await file.text());
      const game = { ...createGame(config), imported: true, actions };
      await saveGame(game);
      const notes: MessageKey[] = [...(rulesAssumed ? ['sgfRulesAssumed' as const] : []), ...(variationsSkipped ? ['sgfVariations' as const] : [])];
      if (notes.length === 0) go(`game/${game.id}/replay`);
      else {
        setImported({ id: game.id, notes });
        refresh();
      }
    } catch (e) {
      setImportError(e instanceof SgfError ? t(`sgf-${e.problem}`, { n: e.move ?? '' }) : t('saveFailed'));
    }
  };
  const refresh = () => listGames().then(setGames, () => setGames([]));
  useEffect(() => { refresh(); }, []);
  const date = new Intl.DateTimeFormat(settings.lang === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <Page back="go" title={t('history')}>
      <div className="form">
        <input ref={picker} type="file" accept=".sgf,application/x-go-sgf,text/plain" hidden data-testid="sgf-file"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importSgf(f); }} />
        <button className="btn" onClick={() => picker.current?.click()}>{t('importSgf')}</button>
        {importError && <p className="alert" role="alert">{importError}</p>}
        {imported && <div className="notice" role="status">{imported.notes.map((n) => <p key={n}>{t(n)}</p>)}<button className="btn primary" onClick={() => go(`game/${imported.id}/replay`)}>{t('openGame')}</button></div>}
      </div>
      {games?.length === 0 && <p className="help section">{t('noGames')}</p>}
      <ul className="games section">
        {games?.map((g) => (
          <li key={g.id}>
            <button className="game-link" onClick={() => go(g.imported ? `game/${g.id}/replay` : `game/${g.id}`)}>
              <strong>{g.imported ? t('importedGame') : resultText(g.result)}</strong>
              <span>{g.mode !== 'local' && `${t(g.mode === 'ai' ? 'playAi' : 'playFriend')} · `}{g.config.size}×{g.config.size} · {t(g.config.rules)} · {t('rowKomi')} {g.config.komi}</span>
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
