import { useSyncExternalStore } from 'react';
import { useSettings } from '../settings.tsx';
import { katago } from './providers.ts';

export const useEngine = () => useSyncExternalStore(katago.watch, () => katago.state);

/** How far KataGo is on its way to this device. Nothing is shown once it can play. */
export function EngineStatus() {
  const { t } = useSettings();
  const engine = useEngine();
  if (engine.phase === 'ready' || engine.phase === 'idle') return null;
  if (engine.phase === 'failed') return <div className="notice" role="alert"><p>{t('engineFailed')}</p><button className="btn" onClick={() => katago.prepare()}>{t('retry')}</button></div>;
  return (
    <label className="progress" data-testid="engine-loading">{engine.phase === 'loading' ? t('engineLoading', { p: Math.floor(engine.share * 100) }) : t('engineStarting')}
      <progress value={engine.phase === 'loading' ? engine.share : 1} />
    </label>
  );
}
