import { useSettings, type Settings } from '../settings.tsx';
import { BoardOptions, Choice, Page } from '../ui.tsx';

export function SettingsScreen() {
  const { settings, update, t } = useSettings();
  return (
    <Page title={t('settings')}>
      <div className="form">
        <Choice<Settings['lang']> label={t('language')} value={settings.lang} onChange={(lang) => update({ lang })} options={[{ value: 'th', text: 'ไทย' }, { value: 'en', text: 'English' }]} />
        <BoardOptions />
        <p className="note">{t('version', { v: __COMMIT__ })}</p>
      </div>
    </Page>
  );
}
