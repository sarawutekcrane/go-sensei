import { setMember, useLounge, dismissInvite } from './account/lounge.ts';
import { useMember } from './account/auth.ts';
import { MEMBERS } from './env.ts';
import { NicknameGate } from './nickname.tsx';
import { Component, Suspense, lazy, useEffect, type ComponentType, type LazyExoticComponent, type ReactNode } from 'react';
import { readySound } from './effects.ts';
import { GAMES, type GameId } from './games.ts';
import { applyUpdate, keepOffline, usePwa } from './pwa.ts';
import { go, roomAddress, useRoute } from './router.ts';
import { Hub } from './screens/Hub.tsx';
import { SettingsScreen } from './screens/SettingsScreen.tsx';
import { useSettings } from './settings.tsx';
import { beforeMatch, useSwipeHome } from './swipe.ts';
import { Page } from './ui.tsx';

type GameScreen = LazyExoticComponent<ComponentType<{ route: string[] }>>;

/** Loaded when the player opens the game, then kept on the device for offline play. Go alone needs a connection to open. */
const Go: GameScreen = lazy(() => import('./games/go.tsx'));
const Othello: GameScreen = lazy(() => import('./games/othello.tsx'));
const Checkers: GameScreen = lazy(() => import('./games/checkers.tsx'));
const Makruk: GameScreen = lazy(() => import('./games/makruk.tsx'));
const Chess: GameScreen = lazy(() => import('./games/chess.tsx'));
const Poker: GameScreen = lazy(() => import('./games/poker.tsx'));
const Dummy: GameScreen = lazy(() => import('./games/dummy.tsx'));
const PokDeng: GameScreen = lazy(() => import('./games/pokdeng.tsx'));
const Bingo: GameScreen = lazy(() => import('./games/bingo.tsx'));
/** Account, friends and rankings, while they are not on hold. */
const Members = __MEMBERS__ ? lazy(() => import('./members/index.tsx')) : null;
const MEMBER_ROUTES = new Set(['account', 'friends', 'player', 'ranking', 'admin']);

/** Lessons, puzzles and the AI setup are gone; old links to them open Go's first screen. */
const GO_ROUTES = new Set(['go', 'local', 'ai', 'online-new', 'online', 'offline-ai', 'game', 'learn', 'puzzles', 'history']);

function gameFor(name = ''): { id: GameId; Screen: GameScreen } | null {
  if (GO_ROUTES.has(name)) return { id: 'go', Screen: Go };
  if (name === 'othello') return { id: 'othello', Screen: Othello };
  if (name === 'checkers') return { id: 'checkers', Screen: Checkers };
  if (name === 'makruk') return { id: 'makruk', Screen: Makruk };
  if (name === 'chess') return { id: 'chess', Screen: Chess };
  if (name === 'poker') return { id: 'poker', Screen: Poker };
  if (name === 'dummy') return { id: 'dummy', Screen: Dummy };
  if (name === 'pokdeng') return { id: 'pokdeng', Screen: PokDeng };
  if (name === 'bingo') return { id: 'bingo', Screen: Bingo };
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
  useEffect(() => { if (id !== 'go') keepOffline(id); }, [id]);
  return <Screen route={route} />;
}

/** An invitation from a friend, shown on every screen. */
function Invites() {
  const { t } = useSettings();
  const invite = useLounge().invites.at(-1);
  const game = GAMES.find((g) => g.open && g.id === invite?.game);
  if (!invite || !game) return null;
  const close = () => dismissInvite(invite.code);
  return (
    <div className="banner" role="alert">{t('invitedYou', { n: invite.from.name, g: t(game.name) })}
      <button className="btn small" onClick={() => { close(); go(roomAddress(game.id, invite.code)); }}>{t('joinRoom')}</button>
      <button className="btn small" onClick={close}>{t('notNow')}</button>
    </div>
  );
}

export function App() {
  const route = useRoute();
  const { t, settings: { sound } } = useSettings();
  useEffect(() => (sound ? readySound() : undefined), [sound]);
  const { updateReady } = usePwa();
  const game = gameFor(route[0]);
  useSwipeHome(game !== null && beforeMatch(game.id, route));
  const member = useMember();
  useEffect(() => setMember(member), [member]);
  return (
    <>
      {updateReady && <div className="banner" role="status">{t('updateReady')}<button className="btn small" onClick={applyUpdate}>{t('updateNow')}</button></div>}
      {MEMBERS && <Invites />}
      {game ? (
        <LoadGuard key={game.id} fallback={<LoadFailed />}>
          <Suspense fallback={<p className="loading help" role="status">{t('loadingGame')}</p>}><NicknameGate><OpenGame {...game} route={route} /></NicknameGate></Suspense>
        </LoadGuard>
      ) : route[0] === 'settings' ? <SettingsScreen /> : Members && MEMBER_ROUTES.has(route[0] ?? '') ? (
        <LoadGuard fallback={<LoadFailed />}><Suspense fallback={null}><Members route={route} /></Suspense></LoadGuard>
      ) : <Hub />}
    </>
  );
}
