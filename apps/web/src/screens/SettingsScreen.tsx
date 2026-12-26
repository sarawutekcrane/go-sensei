import { useSettings, type Settings } from '../settings.tsx';
import { Choice, Page } from '../ui.tsx';

export function SettingsScreen() {
  const { settings, update, t } = useSettings();
  return (
    <Page title={t('settings')}>
      <div className="form">
        <Choice<Settings['lang']> label={t('language')} value={settings.lang} onChange={(lang) => update({ lang })} options={[{ value: 'th', text: 'ไทย' }, { value: 'en', text: 'English' }]} />
        <Choice<Settings['theme']> label={t('theme')} value={settings.theme} onChange={(theme) => update({ theme })} options={[{ value: 'classic', text: t('themeClassic') }, { value: 'dark', text: t('themeDark') }]} />
        <Choice<Settings['confirm']> label={t('confirmMove')} value={settings.confirm} onChange={(confirm) => update({ confirm })} options={[{ value: 'auto', text: t('confirmAuto') }, { value: 'on', text: t('on') }, { value: 'off', text: t('off') }]} />
        <Choice label={t('coordinates')} value={settings.coordinates ? 'on' : 'off'} onChange={(v) => update({ coordinates: v === 'on' })} options={[{ value: 'on', text: t('on') }, { value: 'off', text: t('off') }]} />
        <p className="note">{t('version', { v: __COMMIT__ })}</p>
      </div>
    </Page>
  );
}
