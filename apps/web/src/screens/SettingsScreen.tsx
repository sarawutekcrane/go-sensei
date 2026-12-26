import { useSettings, type Settings } from '../settings.tsx';
import { BoardOptions, Choice, CoachChoice, Page } from '../ui.tsx';

export function SettingsScreen() {
  const { settings, update, t } = useSettings();
  return (
    <Page title={t('settings')}>
      <div className="form">
        <Choice<Settings['lang']> label={t('language')} value={settings.lang} onChange={(lang) => update({ lang })} options={[{ value: 'th', text: 'ไทย' }, { value: 'en', text: 'English' }]} />
        <CoachChoice />
        <p className="help">{t('coachAbout')}</p>
        <BoardOptions />
        <p className="note"><a className="tap" href={`${import.meta.env.BASE_URL}licenses.txt`} target="_blank" rel="noreferrer">{t('licenses')}</a></p>
        <p className="note">{t('version', { v: __COMMIT__ })}</p>
      </div>
    </Page>
  );
}
