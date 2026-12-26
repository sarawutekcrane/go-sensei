import { GAMES } from '../games.ts';
import { keepOffline, removeOffline, usePwa } from '../pwa.ts';
import { useSettings, type Settings } from '../settings.tsx';
import { BoardOptions, Choice, CoachChoice, Page, ThemeChoice } from '../ui.tsx';

function OfflineGames() {
  const { t } = useSettings();
  const { offline } = usePwa();
  return (
    <section>
      <h2 className="list-title">{t('offlineGames')}</h2>
      <p className="help">{t('offlineGamesHelp')}</p>
      <ul className="games">
        {GAMES.filter((g) => g.open).map(({ id, name }) => {
          const has = offline.includes(id);
          return (
            <li key={id} className="offline-game">
              <span><strong>{t(name)}</strong><small>{t(has ? 'offlineYes' : 'offlineNo')}</small></span>
              <button className="btn" onClick={() => (has ? removeOffline : keepOffline)(id)}>{t(has ? 'removeGame' : 'storeGame')}</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** `from` names the game whose home screen opened the settings. */
export function SettingsScreen({ from }: { from?: string }) {
  const { settings, update, t } = useSettings();
  return (
    <Page back={GAMES.some((g) => g.open && g.id === from) ? from : ''} title={t('settings')}>
      <div className="form">
        <Choice<Settings['lang']> label={t('language')} value={settings.lang} onChange={(lang) => update({ lang })} options={[{ value: 'th', text: 'ไทย' }, { value: 'en', text: 'English' }]} />
        <ThemeChoice />
        <h2 className="list-title">{t('goGame')}</h2>
        <CoachChoice />
        <p className="help">{t('coachAbout')}</p>
        <BoardOptions />
        <OfflineGames />
        <p className="note"><a className="tap" href={`${import.meta.env.BASE_URL}licenses.txt`} target="_blank" rel="noreferrer">{t('licenses')}</a></p>
        <p className="note">{t('version', { v: __COMMIT__ })}</p>
      </div>
    </Page>
  );
}
