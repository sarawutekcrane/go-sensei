import { canVibrate } from '../effects.ts';
import { GAMES } from '../games.ts';
import type { MessageKey } from '../messages.ts';
import { keepOffline, removeOffline, usePwa } from '../pwa.ts';
import { useSettings, type Settings } from '../settings.tsx';
import { Choice, Page } from '../ui.tsx';

function OfflineGames() {
  const { t } = useSettings();
  const { offline } = usePwa();
  return (
    <section>
      <h2 className="list-title">{t('offlineGames')}</h2>
      <p className="help">{t('offlineGamesHelp')}</p>
      <ul className="games">
        {GAMES.filter((g) => g.open && g.id !== 'go').map(({ id, name }) => {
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

/** What holds for the whole app. How a game is played is chosen in that game. */
export function SettingsScreen() {
  const { settings, update, t } = useSettings();
  const toggle = (label: MessageKey, key: 'sound' | 'vibrate' | 'animate') => (
    <label className="toggle"><span>{t(label)}</span><input type="checkbox" role="switch" checked={settings[key]} onChange={(e) => update({ [key]: e.target.checked })} /></label>
  );
  return (
    <Page title={t('settings')}>
      <div className="form">
        <Choice<Settings['lang']> label={t('language')} value={settings.lang} onChange={(lang) => update({ lang })} options={[{ value: 'th', text: 'ไทย' }, { value: 'en', text: 'English' }]} />
        <Choice<Settings['theme']> label={t('theme')} value={settings.theme} onChange={(theme) => update({ theme })} options={[{ value: 'classic', text: t('themeLight') }, { value: 'dark', text: t('themeDark') }]} />
        <Choice<Settings['look']> label={t('boardLook')} value={settings.look} onChange={(look) => update({ look })}
          options={[{ value: 'classic', text: t('lookClassic') }, { value: 'wood', text: t('lookWood') }, { value: 'modern', text: t('lookModern') }]} />
        <Choice<Settings['table']> label={t('tableLook')} value={settings.table} onChange={(table) => update({ table })}
          options={[{ value: 'green', text: t('lookGreen') }, { value: 'blue', text: t('lookBlue') }, { value: 'red', text: t('lookRed') }]} />
        <Choice<Settings['bingoCard']> label={t('bgLook')} value={settings.bingoCard} onChange={(bingoCard) => update({ bingoCard })}
          options={[{ value: 'classic', text: t('lookClassic') }, { value: 'modern', text: t('lookModern') }, { value: 'colorful', text: t('bgColorful') }]} />
        <Choice<Settings['ball']> label={t('bgBall')} value={settings.ball} onChange={(ball) => update({ ball })}
          options={[{ value: 'off', text: t('off') }, { value: 'short', text: t('bgShort') }, { value: 'full', text: t('bgLong') }]} />
        <div className="toggles">
          {toggle('sound', 'sound')}
          {canVibrate && toggle('vibration', 'vibrate')}
          {toggle('animation', 'animate')}
        </div>
        <Choice<Settings['saver']> label={t('saver')} value={settings.saver} onChange={(saver) => update({ saver })}
          options={[{ value: 'auto', text: t('saverAuto') }, { value: 'on', text: t('on') }, { value: 'off', text: t('off') }]} />
        <p className="help">{t('saverHelp')}</p>
        <OfflineGames />
        <p className="note"><a className="tap" href={`${import.meta.env.BASE_URL}licenses.txt`} target="_blank" rel="noreferrer">{t('licenses')}</a></p>
        <p className="note">{t('version', { v: __COMMIT__ })}</p>
      </div>
    </Page>
  );
}
