import { Component, Suspense, lazy, useEffect, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import type { GameId } from './games.ts';
import { applyUpdate, keepOffline, usePwa } from './pwa.ts';
import { useRoute } from './router.ts';
import { Hub } from './screens/Hub.tsx';
import { SettingsScreen } from './screens/SettingsScreen.tsx';
import { useSettings } from './settings.tsx';
import { Page } from './ui.tsx';

type GameScreen = LazyExoticComponent<ComponentType<{ route: string[] }>>;

/** Loaded when the player opens the game, then kept on the device for offline play. */
const Go: GameScreen = lazy(() => import('./games/go.tsx'));
const Othello: GameScreen = lazy(() => import('./games/othello.tsx'));

const GO_ROUTES = new Set(['go', 'local', 'ai', 'online-new', 'online', 'offline-ai', 'game', 'learn', 'puzzles', 'history']);

function gameFor(name = ''): { id: GameId; Screen: GameScreen } | null {
  if (GO_ROUTES.has(name)) return { id: 'go', Screen: Go };
  if (name === 'othello') return { id: 'othello', Screen: Othello };
  return null;
}

/** A game's files can be missing when the network is off, or when a newer version replaced them while this page was open. */
class LoadGuard extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(e: unknown) {
    if (e instanceof Error && /import|module|chunk|load/i.test(e.message)) return { failed: true };
    throw e;
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function LoadFailed() {
  const { t } = useSettings();
  return (
    <Page title="EinsUn Game Center">
      <div className="form">
        <p className="alert" role="alert">{t('gameNotLoaded')}</p>
        <button className="btn primary" onClick={() => { applyUpdate(); location.reload(); }}>{t('retry')}</button>
      </div>
    </Page>
  );
}

function OpenGame({ id, Screen, route }: { id: GameId; Screen: GameScreen; route: string[] }) {
  useEffect(() => keepOffline(id), [id]);
  return <Screen route={route} />;
}

export function App() {
  const route = useRoute();
  const { t } = useSettings();
  const { updateReady } = usePwa();
  const game = gameFor(route[0]);
  return (
    <>
      {updateReady && <div className="banner" role="status">{t('updateReady')}<button className="btn small" onClick={applyUpdate}>{t('updateNow')}</button></div>}
      {game ? (
        <LoadGuard key={game.id} fallback={<LoadFailed />}>
          <Suspense fallback={<p className="loading help" role="status">{t('loadingGame')}</p>}><OpenGame {...game} route={route} /></Suspense>
        </LoadGuard>
      ) : route[0] === 'settings' ? <SettingsScreen from={route[1]} /> : <Hub />}
    </>
  );
}
