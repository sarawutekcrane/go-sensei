import { useEffect, useRef, useState } from 'react';
import type { Profile } from '@go-sensei/ai';
import { KATAGO, KATAGO_BYTES } from '../ai/engine-manifest.ts';
import { IntegrityError, install, installState, uninstall, type InstallState } from '../ai/engine-store.ts';
import { katago } from '../ai/providers.ts';
import type { MessageKey } from '../messages.ts';
import { usePwa } from '../pwa.ts';
import { useSettings } from '../settings.tsx';
import { Choice, Confirm, Page } from '../ui.tsx';

const mb = (n: number) => (n / 1e6).toFixed(1);
// Smallest module using a SIMD instruction; valid only where WebAssembly SIMD works.
const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
export const engineSupported = () => typeof WebAssembly === 'object' && WebAssembly.validate(SIMD) && 'caches' in globalThis && !!globalThis.crypto?.subtle;

export function OfflineAi() {
  const { t, settings, update } = useSettings();
  const { offline } = usePwa();
  const [state, setState] = useState<InstallState | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [removing, setRemoving] = useState(false);
  const [verified, setVerified] = useState(false);
  const job = useRef<AbortController | null>(null);
  const supported = engineSupported();

  const refresh = async () => {
    setState(await installState());
  };
  useEffect(() => {
    refresh().catch(() => setState('absent'));
    return () => job.current?.abort();
  }, []);

  /** Runs one real search, so "ready" means the installed engine works and not only that files exist. */
  const check = async (signal: AbortSignal) => {
    await katago.chooseMove({ config: { size: 9, rules: 'chinese', komi: 7.5, handicap: 0 }, actions: [], level: 4, profile: 'lite' }, signal);
    setVerified(true);
  };

  const run = async (work: (signal: AbortSignal) => Promise<void>) => {
    const control = new AbortController();
    job.current = control;
    setError(null);
    try {
      await work(control.signal);
    } catch (e) {
      if (!control.signal.aborted) {
        setError(e instanceof IntegrityError ? 'installCorrupt' : e instanceof DOMException && e.name === 'QuotaExceededError' ? 'installFull' : navigator.onLine ? 'installFailed' : 'installOffline');
      }
    }
    if (!control.signal.aborted) await refresh();
  };

  const startInstall = () => run(async (signal) => {
    setProgress(0);
    try {
      await install((done, total) => setProgress(done / total), signal);
      await refresh();
      await check(signal);
    } finally {
      setProgress(null);
    }
  });

  const busy = progress !== null;
  const ready = state === 'installed' && verified && offline.includes('go');
  return (
    <Page back="go" title={t('offlineAi')}>
      <div className="form">
        <section className="engine">
          <h2>{KATAGO.name}</h2>
          <p className="status-line" data-testid="engine-status">
            {!supported ? t('engineUnsupported') : state === null ? '…' : ready ? t('engineReady') : state === 'installed' ? t('engineInstalled') : state === 'incomplete' ? t('engineIncomplete') : t('engineAbsent')}
          </p>
          <p className="help">{t('engineAbout', { mb: mb(KATAGO_BYTES) })}</p>
          {progress !== null && <label className="progress">{t('installing', { p: Math.floor(progress * 100) })}<progress value={progress} /></label>}
          {error && <p className="alert" role="alert">{t(error)}</p>}
          <div className="row">
            {supported && state !== 'installed' && state !== null && <button className="btn primary" disabled={busy} onClick={startInstall}>{t(state === 'incomplete' ? 'repair' : 'install', { mb: mb(KATAGO_BYTES) })}</button>}
            {supported && state === 'installed' && !verified && <button className="btn primary" disabled={busy} onClick={() => run(check)}>{t('checkEngine')}</button>}
            {state !== 'absent' && state !== null && <button className="btn" disabled={busy} onClick={() => setRemoving(true)}>{t('remove')}</button>}
          </div>
        </section>
        <Choice<Profile> label={t('profile')} value={settings.profile} onChange={(profile) => update({ profile })} options={[
          { value: 'lite', text: t('profileLite'), sub: t('upTo', { s: 3 }) }, { value: 'balanced', text: t('profileBalanced'), sub: t('upTo', { s: 8 }) }, { value: 'strong', text: t('profileStrong'), sub: t('upTo', { s: 20 }) },
        ]} />
        <p className="help">{t('profileHelp')}</p>
        <p className="help">{t('coachAbout')}</p>
      </div>
      {removing && <Confirm text={t('confirmRemove')} action={t('remove')} onClose={() => setRemoving(false)}
        onConfirm={() => { setRemoving(false); setVerified(false); katago.stop(); uninstall().then(refresh); }} />}
    </Page>
  );
}
