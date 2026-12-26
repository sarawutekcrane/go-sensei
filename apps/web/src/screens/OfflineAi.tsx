import { useEffect, useRef, useState } from 'react';
import type { Profile } from '@go-sensei/ai';
import type { BoardSize } from '@go-sensei/rules';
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

interface Bench { size: BoardSize; first: number; perVisit: number }

export function OfflineAi() {
  const { t, settings, update } = useSettings();
  const { shellReady } = usePwa();
  const [state, setState] = useState<InstallState | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  const [storage, setStorage] = useState<{ used: number; free: number } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [verified, setVerified] = useState(false);
  const [bench, setBench] = useState<Bench[] | 'running' | null>(null);
  const job = useRef<AbortController | null>(null);
  const supported = engineSupported();

  const refresh = async () => {
    setState(await installState());
    const e = await navigator.storage?.estimate?.();
    if (e?.quota) setStorage({ used: e.usage ?? 0, free: e.quota - (e.usage ?? 0) });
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

  const startBench = () => run(async (signal) => {
    setBench('running');
    try {
      const out: Bench[] = [];
      for (const size of [9, 13, 19] as const) {
        const query = (visits: number) => ({ size, komi: 7.5, rules: 'japanese', initialStones: [], initialPlayer: 'B' as const, moves: [['B', 2, 2]] as [string, number, number][], visits });
        const first = (await katago.search(query(2), 30_000, signal)).ms;
        const more = await katago.search(query(18), 30_000, signal);
        out.push({ size, first: Math.round(first), perVisit: Math.round(more.ms / Math.max(1, (more.reply.visits ?? 18) - 2)) });
      }
      setVerified(true);
      setBench(out);
    } catch (e) {
      setBench(null);
      throw e;
    }
  });

  const busy = progress !== null || bench === 'running';
  const ready = state === 'installed' && verified && shellReady;
  return (
    <Page title={t('offlineAi')}>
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
        {state === 'installed' && (
          <section className="engine">
            <button className="btn" disabled={busy} onClick={startBench}>{t(bench === 'running' ? 'benchRunning' : 'bench')}</button>
            {Array.isArray(bench) && (
              <table className="score" data-testid="bench">
                <thead><tr><th>{t('boardSize')}</th><th>{t('benchFirst')}</th><th>{t('benchVisit')}</th></tr></thead>
                <tbody>{bench.map((b) => <tr key={b.size}><th>{b.size}×{b.size}</th><td>{b.first} ms</td><td>{b.perVisit} ms</td></tr>)}</tbody>
              </table>
            )}
          </section>
        )}
        <table className="score">
          <tbody>
            <tr><th>{t('engineVersion')}</th><td>{KATAGO.version}</td></tr>
            <tr><th>{t('engineModel')}</th><td>g170 b10c128</td></tr>
            <tr><th>WebAssembly SIMD</th><td>{t(supported ? 'available' : 'unavailable')}</td></tr>
            <tr><th>WebGPU</th><td>{t('gpu' in navigator ? 'gpuUnused' : 'unavailable')}</td></tr>
            {storage && <tr><th>{t('storageFree')}</th><td>{storage.free >= 1e9 ? `${(storage.free / 1e9).toFixed(1)} GB` : `${mb(storage.free)} MB`}</td></tr>}
          </tbody>
        </table>
        <p className="help">{t('coachAbout')}</p>
      </div>
      {removing && <Confirm text={t('confirmRemove')} action={t('remove')} onClose={() => setRemoving(false)}
        onConfirm={() => { setRemoving(false); setVerified(false); setBench(null); katago.stop(); uninstall().then(refresh); }} />}
    </Page>
  );
}
